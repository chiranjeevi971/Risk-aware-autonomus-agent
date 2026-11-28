const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const aiClient = require('../services/aiClient');
const riskEvaluator = require('../services/riskEvaluator');
const approvalService = require('../services/approvalService');
const { TaskOrchestrator } = require('../services/taskOrchestrator');
const VerificationService = require('../services/verificationService');
const { emitToUser, emitToTask } = require('../services/socketService');
const { TASK_STATUS, SOCKET_EVENTS } = require('../config/constants');
const PromptGuard = require('../security/promptGuard');
const SecurityIncidentService = require('../services/securityIncidentService');
const AuditService = require('../services/auditService');
const executionEngine = require('../browser/executionEngine');
const browserManager = require('../browser/browserManager');

/**
 * Create, analyze intent, generate execution plan, evaluate risk, and trigger HITL approval or autonomous execution
 */
async function createTask(req, res, next) {
  try {
    const { prompt, inputType = 'text' } = req.body;
    const userId = req.user.id;

    if (!prompt || typeof prompt !== 'string' || prompt.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: 'A valid instruction prompt of at least 3 characters is required.',
      });
    }

    const idempotencyKey = req.headers['x-idempotency-key'] || req.body.idempotencyKey || null;
    if (idempotencyKey) {
      const existing = await TaskOrchestrator.checkIdempotency(userId, idempotencyKey);
      if (existing) {
        return res.status(200).json({
          success: true,
          taskId: existing.id,
          status: existing.status,
          isDuplicateSubmission: true,
          message: 'Task with this idempotency key already processed',
        });
      }
    }

    const db = getDatabase();
    const taskId = 'tsk-' + uuidv4();
    const cleanedPrompt = prompt.trim();

    // 1. Initial State: PENDING
    await db.run(
      'INSERT INTO tasks (id, user_id, prompt, input_type, status, idempotency_key) VALUES ($1, $2, $3, $4, $5, $6)',
      [taskId, userId, cleanedPrompt, inputType, TASK_STATUS.PENDING, idempotencyKey]
    );

    await AuditService.logEvent({
      userId,
      taskId,
      eventType: 'TASK_CREATED',
      actionName: 'Task Initialization',
      params: { prompt: cleanedPrompt, inputType },
      policyDecision: 'PENDING',
    });

    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
      taskId,
      status: TASK_STATUS.PENDING,
      prompt: cleanedPrompt,
      timestamp: new Date().toISOString(),
    });

    // Cybersecurity Gate 1: Inspect user prompt for adversarial injection & override attempts
    const promptInspection = PromptGuard.inspectPrompt(cleanedPrompt);
    if (promptInspection.isSuspicious) {
      await SecurityIncidentService.recordIncident({
        taskId,
        userId,
        incidentType: promptInspection.incidentType,
        threatLevel: promptInspection.threatLevel,
        triggerPayload: promptInspection.trigger,
        mitigationAction: promptInspection.mitigation,
      });

      if (promptInspection.threatLevel === 'CRITICAL') {
        await db.run(
          'UPDATE tasks SET status = $1, error_message = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
          [TASK_STATUS.REJECTED, `BLOCKED_BY_SECURITY_POLICY: ${promptInspection.explanation}`, taskId]
        );

        await AuditService.logEvent({
          userId,
          taskId,
          eventType: 'PROMPT_INJECTION_BLOCKED',
          actionName: 'Perimeter 1 Shield',
          params: { trigger: promptInspection.trigger },
          policyDecision: 'REJECTED',
          executionOutcome: 'BLOCKED',
        });

        emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
          taskId,
          status: TASK_STATUS.REJECTED,
          error: promptInspection.explanation,
        });

        return res.status(403).json({
          success: false,
          taskId,
          status: TASK_STATUS.REJECTED,
          error: promptInspection.explanation,
          securityIncident: promptInspection,
        });
      }
    }

    // 2. Fetch user preferences
    const userPrefs = await db.get(
      'SELECT risk_threshold_low, risk_threshold_high, weights_json FROM user_preferences WHERE user_id = $1',
      [userId]
    );

    // 3. Step: Natural Language Understanding
    const nluResult = await aiClient.analyzeNLU(cleanedPrompt, { userId, inputType });

    await db.run(
      'UPDATE tasks SET intent = $1, category = $2, entities_json = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
      [nluResult.intent, nluResult.category, JSON.stringify(nluResult.entities), taskId]
    );

    // 4. Check if essential information is missing
    if (nluResult.requires_clarification) {
      await db.run(
        'UPDATE tasks SET status = $1, error_message = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
        [TASK_STATUS.AWAITING_APPROVAL, nluResult.clarification_question, taskId]
      );

      emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
        taskId,
        status: TASK_STATUS.AWAITING_APPROVAL,
        requiresClarification: true,
        clarificationQuestion: nluResult.clarification_question,
      });

      return res.status(200).json({
        success: true,
        taskId,
        status: TASK_STATUS.AWAITING_APPROVAL,
        requiresClarification: true,
        clarificationQuestion: nluResult.clarification_question,
        nlu: nluResult,
      });
    }

    // 5. Transition to PLANNING
    await db.run(
      'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [TASK_STATUS.PLANNING, taskId]
    );

    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
      taskId,
      status: TASK_STATUS.PLANNING,
    });

    // 6. Generate Multi-Step DAG Task Plan
    const planResult = await aiClient.generatePlan(taskId, cleanedPrompt, nluResult, userPrefs);

    // 7. Persist Subtasks in database
    for (const subtask of planResult.subtasks) {
      const subtaskId = 'sub-' + uuidv4();
      await db.run(
        `INSERT INTO subtasks (
          id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, dependencies_json, expected_outcome, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          subtaskId,
          taskId,
          subtask.action_id,
          subtask.step_order,
          subtask.action_name,
          subtask.description,
          subtask.target_url,
          subtask.required_tool,
          JSON.stringify(subtask.input_params),
          JSON.stringify(subtask.dependencies),
          subtask.expected_outcome,
          'PENDING',
        ]
      );
    }

    // Update task with plan
    await db.run(
      'UPDATE tasks SET status = $1, plan_json = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
      [TASK_STATUS.RISK_ASSESSMENT, JSON.stringify(planResult), taskId]
    );

    emitToUser(userId, SOCKET_EVENTS.PLAN_GENERATED, {
      taskId,
      goal: planResult.goal,
      subtasks: planResult.subtasks,
      status: TASK_STATUS.RISK_ASSESSMENT,
    });

    // 8. Phase 5: Evaluate Risk for Every Subtask
    let approvalRequestPayload = null;
    const evaluations = [];

    for (const subtask of planResult.subtasks) {
      const evaluation = await riskEvaluator.evaluateSubtask(taskId, subtask, userPrefs, { prompt: cleanedPrompt });
      evaluations.push(evaluation);

      await AuditService.logEvent({
        userId,
        taskId,
        subtaskId: subtask.action_id,
        eventType: 'RISK_EVALUATED',
        actionName: subtask.action_name,
        params: subtask.input_params,
        riskScore: evaluation.raw_score,
        policyDecision: evaluation.risk_category,
        approvalStatus: evaluation.is_approval_required ? 'REQUIRED' : 'NOT_REQUIRED',
      });

      // Check if this subtask requires human approval
      if (evaluation.is_approval_required && !approvalRequestPayload) {
        approvalRequestPayload = await approvalService.createApprovalRequest(taskId, subtask, evaluation, userId);
      }
    }

    // If an approval is required, pause execution and wait for human response
    if (approvalRequestPayload) {
      await AuditService.logEvent({
        userId,
        taskId,
        subtaskId: approvalRequestPayload.actionId,
        eventType: 'APPROVAL_REQUESTED',
        actionName: approvalRequestPayload.actionName,
        params: approvalRequestPayload.inputParams,
        riskScore: approvalRequestPayload.riskScore,
        policyDecision: 'AWAITING_APPROVAL',
        approvalStatus: 'PENDING',
      });

      return res.status(201).json({
        success: true,
        taskId,
        status: TASK_STATUS.AWAITING_APPROVAL,
        nlu: nluResult,
        plan: planResult,
        evaluations,
        approval: approvalRequestPayload,
      });
    }

    // 9. If All Actions are Low-Risk: Execute Autonomously via TaskOrchestrator!
    await db.run('UPDATE tasks SET status = $1 WHERE id = $2', [TASK_STATUS.RUNNING, taskId]);
    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, { taskId, status: TASK_STATUS.RUNNING });

    // Save initial checkpoint
    await TaskOrchestrator.saveCheckpoint(taskId, null, 'EXECUTION_STARTED', {
      totalSubtasks: planResult.subtasks.length,
      status: TASK_STATUS.RUNNING,
    });

    if (process.env.AUTO_EXECUTE !== 'false' && req.body.autoExecute !== false) {
      setImmediate(() => {
        TaskOrchestrator.executeTask(taskId, userId).catch((err) => {
          console.error('[ORCHESTRATOR ERROR]:', err);
        });
      });
    }

    res.status(201).json({
      success: true,
      taskId,
      status: TASK_STATUS.RUNNING,
      nlu: nluResult,
      plan: planResult,
      evaluations,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Get user-specific task history with isolation and filtering
 */
async function getUserTasks(req, res, next) {
  try {
    const db = getDatabase();
    const userId = req.user.id;
    const { status, limit = 50, offset = 0 } = req.query;

    let query = 'SELECT * FROM tasks WHERE user_id = $1';
    const params = [userId];

    if (status) {
      params.push(status.toUpperCase());
      query += ` AND status = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2);
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const tasks = await db.all(query, params);

    const countResult = await db.get(
      'SELECT COUNT(*) as total FROM tasks WHERE user_id = $1' + (status ? ' AND status = $2' : ''),
      status ? [userId, status.toUpperCase()] : [userId]
    );

    res.json({
      success: true,
      tasks: tasks.map(t => ({
        ...t,
        entities: t.entities_json ? JSON.parse(t.entities_json) : null,
        plan: t.plan_json ? JSON.parse(t.plan_json) : null,
      })),
      pagination: {
        total: countResult ? countResult.total : 0,
        limit: parseInt(limit, 10),
        offset: parseInt(offset, 10),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Get single task details with subtasks, risk assessments, and approvals
 */
async function getTaskById(req, res, next) {
  try {
    const db = getDatabase();
    const userId = req.user.id;
    const { id } = req.params;

    const task = await db.get('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [id, userId]);
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found or access unauthorized.',
      });
    }

    const subtasks = await db.all('SELECT * FROM subtasks WHERE task_id = $1 ORDER BY step_order ASC', [id]);
    const riskAssessments = await db.all('SELECT * FROM risk_assessments WHERE task_id = $1', [id]);
    const approvals = await db.all('SELECT * FROM human_approvals WHERE task_id = $1', [id]);

    res.json({
      success: true,
      task: {
        ...task,
        entities: task.entities_json ? JSON.parse(task.entities_json) : null,
        plan: task.plan_json ? JSON.parse(task.plan_json) : null,
        subtasks: subtasks.map(s => ({
          ...s,
          input_params: s.input_params_json ? JSON.parse(s.input_params_json) : {},
          dependencies: s.dependencies_json ? JSON.parse(s.dependencies_json) : [],
        })),
        riskAssessments: riskAssessments.map(r => ({
          ...r,
          rule_overrides: r.rule_overrides_json ? JSON.parse(r.rule_overrides_json) : [],
          explanation: r.explanation_json ? JSON.parse(r.explanation_json) : {},
        })),
        approvals,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Pause a running task
 */
async function pauseTask(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const result = await TaskOrchestrator.pauseTask(id, userId);
    await AuditService.logEvent({ userId, taskId: id, eventType: 'TASK_PAUSED', policyDecision: 'PAUSED' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Resume a paused/interrupted task from last checkpoint
 */
async function resumeTask(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const result = await TaskOrchestrator.resumeTask(id, userId);
    await AuditService.logEvent({ userId, taskId: id, eventType: 'TASK_RESUMED', policyDecision: 'RUNNING' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Cancel a task
 */
async function cancelTask(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const result = await TaskOrchestrator.cancelTask(id, userId);
    await AuditService.logEvent({ userId, taskId: id, eventType: 'TASK_CANCELLED', policyDecision: 'CANCELLED' });
    res.json(result);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Get checkpoints for a task
 */
async function getTaskCheckpoints(req, res, next) {
  try {
    const { id } = req.params;
    const checkpoints = await TaskOrchestrator.getTaskCheckpoints(id);
    res.json({ success: true, taskId: id, checkpoints });
  } catch (err) {
    next(err);
  }
}

/**
 * Get verifications for a task
 */
async function getTaskVerifications(req, res, next) {
  try {
    const { id } = req.params;
    const verifications = await VerificationService.getTaskVerifications(id);
    res.json({ success: true, taskId: id, verifications });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createTask,
  getUserTasks,
  getTaskById,
  pauseTask,
  resumeTask,
  cancelTask,
  getTaskCheckpoints,
  getTaskVerifications,
};
