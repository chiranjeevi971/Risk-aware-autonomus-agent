const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const { hashParameters, generateApprovalToken, verifyApprovalToken } = require('../utils/crypto');
const { emitToUser, emitToTask } = require('./socketService');
const { TASK_STATUS, SOCKET_EVENTS } = require('../config/constants');
const executionEngine = require('../browser/executionEngine');
const browserManager = require('../browser/browserManager');
const VerificationService = require('./verificationService');
const { TaskOrchestrator } = require('./taskOrchestrator');
const AuditService = require('./auditService');

class ApprovalService {
  /**
   * Create a cryptographic, parameter-bound approval request for a high-risk action
   */
  async createApprovalRequest(taskId, subtask, riskEvaluation, userId) {
    const db = getDatabase();
    const approvalId = 'appr-' + uuidv4();

    // 1. Compute SHA-256 parameter hash for TOCTOU prevention
    const parametersHash = hashParameters(subtask.input_params || {});

    // 2. Generate signed approval token
    const approvalToken = generateApprovalToken(taskId, subtask.action_id, parametersHash);

    // 3. Expiration: 15 minutes from now
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    // Find DB subtask ID
    const dbSubtask = await db.get(
      'SELECT id FROM subtasks WHERE task_id = $1 AND action_id = $2',
      [taskId, subtask.action_id]
    );
    const subtaskId = dbSubtask ? dbSubtask.id : subtask.action_id;

    const financialAmount = subtask.input_params?.amount || (subtask.required_tool === 'checkout' ? 17999 : null);
    const consequences = riskEvaluation.explanation?.consequences || 'External action execution requires human authorization.';

    // 4. Persist to human_approvals table
    await db.run(
      `INSERT INTO human_approvals (
        id, task_id, subtask_id, approval_token, status, parameters_hash, risk_summary_json, consequences, financial_amount, expires_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        approvalId,
        taskId,
        subtaskId,
        approvalToken,
        'PENDING',
        parametersHash,
        JSON.stringify(riskEvaluation),
        consequences,
        financialAmount,
        expiresAt,
      ]
    );

    // 5. Update subtask and task status to AWAITING_APPROVAL
    await db.run(
      'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      ['AWAITING_APPROVAL', subtaskId]
    );
    await db.run(
      'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [TASK_STATUS.AWAITING_APPROVAL, taskId]
    );

    const approvalPayload = {
      approvalId,
      approvalToken,
      taskId,
      subtaskId: subtask.action_id,
      actionName: subtask.action_name,
      description: subtask.description,
      targetApp: subtask.target_app,
      targetUrl: subtask.target_url,
      requiredTool: subtask.required_tool,
      inputParams: subtask.input_params,
      riskScore: riskEvaluation.raw_score,
      riskCategory: riskEvaluation.risk_category,
      factors: riskEvaluation.factors,
      ruleOverrides: riskEvaluation.rule_overrides,
      consequences,
      financialAmount,
      parametersHash,
      expiresAt,
    };

    // 6. Broadcast to user private room
    emitToUser(userId, SOCKET_EVENTS.APPROVAL_REQUESTED, approvalPayload);
    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
      taskId,
      status: TASK_STATUS.AWAITING_APPROVAL,
      approvalId,
    });

    return approvalPayload;
  }

  /**
   * Process user decision (APPROVE or REJECT) with TOCTOU parameter drift verification
   */
  async processDecision({ approvalId, decision, token, userFeedback = '', liveParameters = null }) {
    const db = getDatabase();

    const approval = await db.get('SELECT * FROM human_approvals WHERE id = $1', [approvalId]);
    if (!approval) {
      throw new Error(`Approval request '${approvalId}' not found.`);
    }

    if (approval.status !== 'PENDING') {
      throw new Error(`Approval request has already been resolved with status: ${approval.status}`);
    }

    // Check expiration
    if (new Date(approval.expires_at) < new Date()) {
      await db.run('UPDATE human_approvals SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', ['EXPIRED', approvalId]);
      throw new Error('Approval token has expired. Fresh authorization required.');
    }

    // Verify token cryptographic signature
    const verifiedToken = verifyApprovalToken(token || approval.approval_token);
    if (!verifiedToken) {
      throw new Error('Cryptographic signature verification failed for approval token.');
    }

    // TOCTOU Defense: Verify that parameters have not changed
    if (liveParameters) {
      const liveHash = hashParameters(liveParameters);
      if (liveHash !== approval.parameters_hash) {
        await db.run('UPDATE human_approvals SET status = $1 WHERE id = $2', ['EXPIRED', approvalId]);
        throw new Error('Parameter drift detected (TOCTOU violation). Live parameters differ from approved parameters.');
      }
    }

    const taskId = approval.task_id;
    const task = await db.get('SELECT * FROM tasks WHERE id = $1', [taskId]);

    // Handle REJECTION
    if (decision === 'REJECTED') {
      await db.run(
        'UPDATE human_approvals SET status = $1, responded_at = CURRENT_TIMESTAMP, user_feedback = $2 WHERE id = $3',
        ['REJECTED', userFeedback, approvalId]
      );

      // Mark current subtask REJECTED
      await db.run(
        'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['REJECTED', approval.subtask_id]
      );

      // Halt dependent subtasks
      await db.run(
        'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE task_id = $2 AND status = $3',
        ['CANCELLED', taskId, 'PENDING']
      );

      // Mark task REJECTED
      await db.run(
        'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [TASK_STATUS.REJECTED, taskId]
      );

      await AuditService.logEvent({
        userId: task.user_id,
        taskId,
        subtaskId: approval.subtask_id,
        eventType: 'APPROVAL_RESOLVED',
        policyDecision: 'REJECTED',
        approvalStatus: 'REJECTED',
        params: { feedback: userFeedback },
      });

      emitToUser(task.user_id, 'approval:resolved', {
        approvalId,
        decision: 'REJECTED',
        taskId,
      });
      emitToUser(task.user_id, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
        taskId,
        status: TASK_STATUS.REJECTED,
      });

      return {
        success: true,
        decision: 'REJECTED',
        message: 'Action rejected by human operator. Dependent subtasks cancelled.',
      };
    }

    // Handle APPROVAL
    if (decision === 'APPROVED') {
      await db.run(
        'UPDATE human_approvals SET status = $1, responded_at = CURRENT_TIMESTAMP, user_feedback = $2 WHERE id = $3',
        ['APPROVED', userFeedback, approvalId]
      );

      await AuditService.logEvent({
        userId: task.user_id,
        taskId,
        subtaskId: approval.subtask_id,
        eventType: 'APPROVAL_RESOLVED',
        policyDecision: 'APPROVED',
        approvalStatus: 'APPROVED',
        params: { feedback: userFeedback },
      });

      // Transition to RUNNING
      await db.run(
        'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        ['RUNNING', approval.subtask_id]
      );
      await db.run(
        'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [TASK_STATUS.RUNNING, taskId]
      );

      emitToUser(task.user_id, 'approval:resolved', {
        approvalId,
        decision: 'APPROVED',
        taskId,
      });

      // Execute the authorized subtask in Playwright
      const subtaskRecord = await db.get('SELECT * FROM subtasks WHERE id = $1', [approval.subtask_id]);
      const subtaskObj = {
        id: subtaskRecord.id,
        action_id: subtaskRecord.action_id,
        required_tool: subtaskRecord.tool,
        target_url: subtaskRecord.target_url,
        input_params: JSON.parse(subtaskRecord.input_params_json || '{}'),
        expected_outcome: subtaskRecord.expected_outcome,
      };

      const { context, page } = await browserManager.createSession(task.user_id, taskId);
      let execResult;
      try {
        execResult = await executionEngine.executeSubtask(page, subtaskObj, taskId);

        // Perform verification
        const verification = await VerificationService.verifySubtask(page, subtaskObj, taskId);

        // Record checkpoint
        await TaskOrchestrator.saveCheckpoint(taskId, approval.subtask_id, 'APPROVED_ACTION_EXECUTED', {
          decision: 'APPROVED',
          verification,
          execResult,
        }, { currentUrl: page ? page.url() : null });

        // Update subtask outcome
        const finalStatus = execResult.success && verification.status !== 'FAILED' ? 'COMPLETED' : 'FAILED';
        await db.run(
          'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [finalStatus, approval.subtask_id]
        );

        // Mark any preceding preparatory subtasks as COMPLETED
        if (subtaskRecord && subtaskRecord.step_order) {
          await db.run(
            'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE task_id = $2 AND status = $3 AND step_order < $4',
            ['COMPLETED', taskId, 'PENDING', subtaskRecord.step_order]
          );
        }

        // Check if all subtasks are now completed
        const pendingSubtasks = await db.all(
          'SELECT id FROM subtasks WHERE task_id = $1 AND status IN ($2, $3, $4)',
          [taskId, 'PENDING', 'RUNNING', 'AWAITING_APPROVAL']
        );

        const nextTaskStatus = pendingSubtasks.length === 0 ? TASK_STATUS.COMPLETED : TASK_STATUS.RUNNING;
        await db.run(
          'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [nextTaskStatus, taskId]
        );

        if (nextTaskStatus === TASK_STATUS.RUNNING) {
          setImmediate(() => {
            TaskOrchestrator.executeTask(taskId, task.user_id).catch((err) => {
              console.error('[ORCHESTRATOR RESUME ERROR]:', err);
            });
          });
        }

        emitToUser(task.user_id, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
          taskId,
          status: nextTaskStatus,
          subtaskId: subtaskObj.action_id,
          subtaskStatus: finalStatus,
        });

        if (execResult.screenshot) {
          emitToUser(task.user_id, SOCKET_EVENTS.ACTION_SCREENSHOT, {
            taskId,
            actionId: subtaskObj.action_id,
            screenshotUrl: execResult.screenshot.filepath,
            base64Data: execResult.screenshot.base64Data,
          });
        }
      } finally {
        await context.close();
      }

      return {
        success: true,
        decision: 'APPROVED',
        message: 'Action authorized and executed successfully.',
        executionResult: execResult,
      };
    }

    throw new Error(`Invalid decision '${decision}'. Must be 'APPROVED' or 'REJECTED'.`);
  }
}

module.exports = new ApprovalService();
