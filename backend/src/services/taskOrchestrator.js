/**
 * Task Orchestrator (Module 7: Persistent Execution & Recovery, Module 8: Verification Engine)
 * Manages the complete 10-state lifecycle:
 * PENDING -> PLANNING -> RISK_ASSESSMENT -> AWAITING_APPROVAL / RUNNING -> PAUSED -> COMPLETED / FAILED / REJECTED / CANCELLED
 *
 * Implements:
 * 1. Execution Checkpoints persistence and restoration
 * 2. Controlled exponential backoff retries for safe actions
 * 3. Irreversible Action Uncertainty Guard (NEVER retries uncertain financial/booking/submission operations)
 * 4. Browser crash detection and seamless recovery
 * 5. Subtask timeout enforcement
 * 6. Idempotency key tracking and duplicate prevention
 * 7. Real-time Pause, Resume, and Cancel coordination
 */

const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const browserManager = require('../browser/browserManager');
const executionEngine = require('../browser/executionEngine');
const VerificationService = require('./verificationService');
const AuditService = require('./auditService');
const { emitToUser } = require('./socketService');
const { SOCKET_EVENTS } = require('../config/constants');

const TASK_STATUS = {
  PENDING: 'PENDING',
  PLANNING: 'PLANNING',
  RISK_ASSESSMENT: 'RISK_ASSESSMENT',
  AWAITING_APPROVAL: 'AWAITING_APPROVAL',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
};

const SUBTASK_STATUS = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  SKIPPED: 'SKIPPED',
};

const SAFE_RETRYABLE_TOOLS = ['navigate', 'search', 'compare', 'fill_form', 'extract_data'];
const IRREVERSIBLE_TOOLS = ['checkout', 'book_flight', 'submit_form', 'register_event'];
const DEFAULT_MAX_RETRIES = 3;
const SUBTASK_TIMEOUT_MS = 30000;

// Active running orchestrations map: taskId -> { isPaused: boolean, isCancelled: boolean, context, page }
const activeRuns = new Map();

class TaskOrchestrator {
  /**
   * Save an execution checkpoint snapshot into database
   */
  static async saveCheckpoint(taskId, subtaskId, checkpointName, stateSnapshot, browserData = {}) {
    const db = getDatabase();
    const checkpointId = 'chk-' + uuidv4();

    try {
      await db.run(
        `INSERT INTO execution_checkpoints (
          id, task_id, subtask_id, checkpoint_name, state_snapshot_json, browser_session_data_json, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)`,
        [
          checkpointId,
          taskId,
          subtaskId,
          checkpointName,
          JSON.stringify(stateSnapshot),
          JSON.stringify(browserData),
        ]
      );

      const task = await db.get('SELECT user_id FROM tasks WHERE id = $1', [taskId]);
      if (task) {
        emitToUser(task.user_id, 'checkpoint:saved', {
          taskId,
          checkpointId,
          checkpointName,
          subtaskId,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.warn(`[ORCHESTRATOR] Failed to save checkpoint: ${err.message}`);
    }

    return checkpointId;
  }

  /**
   * Get latest execution checkpoint for a task
   */
  static async getLatestCheckpoint(taskId) {
    const db = getDatabase();
    const row = await db.get(
      'SELECT * FROM execution_checkpoints WHERE task_id = $1 ORDER BY created_at DESC LIMIT 1',
      [taskId]
    );
    if (!row) return null;
    return {
      ...row,
      state_snapshot: row.state_snapshot_json ? JSON.parse(row.state_snapshot_json) : {},
      browser_data: row.browser_session_data_json ? JSON.parse(row.browser_session_data_json) : {},
    };
  }

  /**
   * Get all checkpoints for a task
   */
  static async getTaskCheckpoints(taskId) {
    const db = getDatabase();
    const rows = await db.all(
      'SELECT * FROM execution_checkpoints WHERE task_id = $1 ORDER BY created_at ASC',
      [taskId]
    );
    return rows.map((r) => ({
      ...r,
      state_snapshot: r.state_snapshot_json ? JSON.parse(r.state_snapshot_json) : {},
      browser_data: r.browser_session_data_json ? JSON.parse(r.browser_session_data_json) : {},
    }));
  }

  /**
   * Execute or resume task subtasks sequentially with full fault-tolerance,
   * checkpoints, verification, and recovery
   */
  static async executeTask(taskId, userId, options = {}) {
    const db = getDatabase();
    const task = await db.get('SELECT * FROM tasks WHERE id = $1', [taskId]);
    if (!task) throw new Error(`Task ${taskId} not found`);

    // Verify task state
    if (task.status === TASK_STATUS.CANCELLED || task.status === TASK_STATUS.REJECTED) {
      throw new Error(`Cannot execute task in status ${task.status}`);
    }

    // Set task to RUNNING
    await db.run('UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [
      TASK_STATUS.RUNNING,
      taskId,
    ]);
    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, { taskId, status: TASK_STATUS.RUNNING });

    // Track active execution
    const runState = {
      isPaused: false,
      isCancelled: false,
      context: null,
      page: null,
    };
    activeRuns.set(taskId, runState);

    // Fetch subtasks ordered by step_order
    const subtasks = await db.all(
      'SELECT * FROM subtasks WHERE task_id = $1 ORDER BY step_order ASC',
      [taskId]
    );

    // Initial browser setup with crash recovery
    let { context, page } = await browserManager.createSession(userId, taskId);
    runState.context = context;
    runState.page = page;

    try {
      for (let i = 0; i < subtasks.length; i++) {
        const subtask = subtasks[i];

        // Check if paused or cancelled by user
        if (runState.isPaused) {
          console.log(`[ORCHESTRATOR] Task ${taskId} execution paused at step ${subtask.step_order}`);
          await TaskOrchestrator.saveCheckpoint(taskId, subtask.id, 'EXECUTION_PAUSED', {
            currentStepOrder: subtask.step_order,
            completedSteps: i,
          }, { currentUrl: page && !page.isClosed() ? page.url() : null });
          return;
        }

        if (runState.isCancelled) {
          console.log(`[ORCHESTRATOR] Task ${taskId} execution cancelled at step ${subtask.step_order}`);
          await db.run('UPDATE tasks SET status = $1 WHERE id = $2', [TASK_STATUS.CANCELLED, taskId]);
          emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, { taskId, status: TASK_STATUS.CANCELLED });
          return;
        }

        // Skip already completed subtasks (in case of resume)
        if (subtask.status === SUBTASK_STATUS.COMPLETED) {
          continue;
        }

        // Save pre-subtask checkpoint
        await TaskOrchestrator.saveCheckpoint(
          taskId,
          subtask.id,
          `BEFORE_SUBTASK_${subtask.action_id}`,
          {
            stepOrder: subtask.step_order,
            actionName: subtask.action_name,
            tool: subtask.tool,
            subtaskStatus: subtask.status,
          },
          { currentUrl: page && !page.isClosed() ? page.url() : null }
        );

        // Mark subtask as RUNNING
        await db.run(
          'UPDATE subtasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
          [SUBTASK_STATUS.RUNNING, subtask.id]
        );
        emitToUser(userId, SOCKET_EVENTS.ACTION_EXECUTING, {
          taskId,
          actionId: subtask.action_id,
          subtaskId: subtask.id,
          stepOrder: subtask.step_order,
        });

        // Parse input params
        let parsedParams = {};
        try {
          parsedParams = typeof subtask.input_params_json === 'string'
            ? JSON.parse(subtask.input_params_json)
            : subtask.input_params_json || {};
        } catch (e) {
          parsedParams = {};
        }

        const executableSubtask = {
          ...subtask,
          input_params: parsedParams,
          required_tool: subtask.tool,
        };

        // Execute subtask with controlled retries and crash recovery
        let execSuccess = false;
        let lastError = null;
        let currentRetry = 0;
        const maxRetries = SAFE_RETRYABLE_TOOLS.includes(subtask.tool) ? DEFAULT_MAX_RETRIES : 0;

        while (!execSuccess && currentRetry <= maxRetries) {
          try {
            // Check & recover from browser crashes before executing
            if (!page || page.isClosed()) {
              console.warn(`[ORCHESTRATOR] Browser crash/closure detected for task ${taskId}. Recreating session...`);
              const recovery = await browserManager.createSession(userId, taskId);
              context = recovery.context;
              page = recovery.page;
              runState.context = context;
              runState.page = page;

              // Restore last known URL if available
              if (subtask.target_url) {
                await page.goto(subtask.target_url, { waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => {});
              }
            }

            // Execute subtask wrapped in timeout
            const execResult = await Promise.race([
              executionEngine.executeSubtask(page, executableSubtask, taskId),
              new Promise((_, reject) =>
                setTimeout(() => reject(new Error(`Subtask execution timed out after ${SUBTASK_TIMEOUT_MS}ms`)), SUBTASK_TIMEOUT_MS)
              ),
            ]);

            // Stream screenshot if present
            if (execResult && execResult.screenshot) {
              emitToUser(userId, SOCKET_EVENTS.ACTION_SCREENSHOT, {
                taskId,
                actionId: subtask.action_id,
                base64Data: execResult.screenshot.base64Data,
              });
            }

            // Perform post-execution verification (Module 8)
            const verification = await VerificationService.verifySubtask(page, executableSubtask, taskId);
            emitToUser(userId, 'verification:completed', verification);

            // Handle UNCERTAIN outcome on irreversible operations: DO NOT RETRY!
            if (verification.status === 'UNCERTAIN' && IRREVERSIBLE_TOOLS.includes(subtask.tool)) {
              console.warn(
                `[ORCHESTRATOR UNCERTAINTY GUARD] Subtask ${subtask.action_id} (${subtask.tool}) produced UNCERTAIN outcome: ${verification.evidence}. BLIND RETRY BLOCKED!`
              );

              await db.run(
                'UPDATE subtasks SET status = $1, execution_result_json = $2, error_message = $3 WHERE id = $4',
                [
                  SUBTASK_STATUS.FAILED,
                  JSON.stringify(execResult),
                  `UNCERTAIN_OUTCOME: ${verification.evidence}. Blind retries blocked by safety policy.`,
                  subtask.id,
                ]
              );

              // Pause task to request operator confirmation
              await db.run('UPDATE tasks SET status = $1, error_message = $2 WHERE id = $3', [
                TASK_STATUS.PAUSED,
                `Paused due to uncertain outcome on irreversible action ${subtask.tool}`,
                taskId,
              ]);
              emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
                taskId,
                status: TASK_STATUS.PAUSED,
                reason: 'UNCERTAIN_OUTCOME_REQUIRES_OPERATOR_VERIFICATION',
              });

              await TaskOrchestrator.saveCheckpoint(taskId, subtask.id, 'UNCERTAIN_OUTCOME_PAUSE', {
                subtaskId: subtask.id,
                verification,
              }, { currentUrl: page.url() });

              return;
            }

            if (verification.status === 'FAILED') {
              throw new Error(verification.evidence || 'Verification indicated subtask execution failed');
            }

            // Successful completion
            execSuccess = true;
            await db.run(
              'UPDATE subtasks SET status = $1, execution_result_json = $2, retry_count = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
              [SUBTASK_STATUS.COMPLETED, JSON.stringify(execResult), currentRetry, subtask.id]
            );

            emitToUser(userId, SOCKET_EVENTS.ACTION_COMPLETED, {
              taskId,
              actionId: subtask.action_id,
              subtaskId: subtask.id,
              verificationStatus: verification.status,
              referenceId: verification.referenceId,
            });

            await AuditService.logEvent({
              userId,
              taskId,
              subtaskId: subtask.id,
              eventType: 'SUBTASK_EXECUTED',
              actionName: subtask.action_name || subtask.tool,
              params: subtask.parameters_json ? JSON.parse(subtask.parameters_json) : null,
              executionOutcome: 'SUCCESS',
              verificationResult: verification.status,
            });

            // Post-completion checkpoint
            await TaskOrchestrator.saveCheckpoint(
              taskId,
              subtask.id,
              `AFTER_SUBTASK_${subtask.action_id}`,
              {
                stepOrder: subtask.step_order,
                status: SUBTASK_STATUS.COMPLETED,
                referenceId: verification.referenceId,
              },
              { currentUrl: page && !page.isClosed() ? page.url() : null }
            );
          } catch (err) {
            lastError = err;
            currentRetry++;

            if (currentRetry <= maxRetries) {
              const backoffMs = Math.min(2 ** currentRetry * 500, 4000);
              console.warn(
                `[ORCHESTRATOR RETRY] Subtask ${subtask.action_id} failed (${err.message}). Retrying in ${backoffMs}ms (${currentRetry}/${maxRetries})...`
              );
              await db.run('UPDATE tasks SET retry_count = retry_count + 1 WHERE id = $1', [taskId]);
              await new Promise((res) => setTimeout(res, backoffMs));
            }
          }
        }

        // If subtask failed after all retries
        if (!execSuccess) {
          console.error(`[ORCHESTRATOR ERROR] Subtask ${subtask.action_id} failed definitively:`, lastError);

          await db.run(
            'UPDATE subtasks SET status = $1, error_message = $2, retry_count = $3 WHERE id = $4',
            [SUBTASK_STATUS.FAILED, lastError ? lastError.message : 'Unknown execution failure', currentRetry, subtask.id]
          );

          await db.run(
            'UPDATE tasks SET status = $1, error_message = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3',
            [TASK_STATUS.FAILED, lastError ? lastError.message : 'Subtask execution failed', taskId]
          );

          emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
            taskId,
            status: TASK_STATUS.FAILED,
            error: lastError ? lastError.message : 'Subtask execution failed',
          });

          await AuditService.logEvent({
            userId,
            taskId,
            subtaskId: subtask.id,
            eventType: 'SUBTASK_FAILED',
            actionName: subtask.action_name || subtask.tool,
            params: subtask.parameters_json ? JSON.parse(subtask.parameters_json) : null,
            executionOutcome: 'FAILED',
            verificationResult: 'FAILED',
          });

          await AuditService.logEvent({
            userId,
            taskId,
            eventType: 'TASK_FAILED',
            executionOutcome: 'FAILED',
            policyDecision: lastError ? lastError.message : 'Subtask execution failed',
          });

          await TaskOrchestrator.saveCheckpoint(taskId, subtask.id, 'SUBTASK_FAILURE', {
            subtaskId: subtask.id,
            error: lastError ? lastError.message : null,
          });

          return;
        }
      }

      // All subtasks completed successfully!
      await db.run(
        'UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
        [TASK_STATUS.COMPLETED, taskId]
      );
      emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, {
        taskId,
        status: TASK_STATUS.COMPLETED,
      });

      await AuditService.logEvent({
        userId,
        taskId,
        eventType: 'TASK_COMPLETED',
        executionOutcome: 'SUCCESS',
        policyDecision: 'ALL_SUBTASKS_COMPLETED',
      });

      await TaskOrchestrator.saveCheckpoint(taskId, null, 'TASK_COMPLETED_SUCCESSFULLY', {
        completedAt: new Date().toISOString(),
      });
    } finally {
      activeRuns.delete(taskId);
      if (context) {
        await context.close().catch(() => {});
      }
    }
  }

  /**
   * Pause a running task
   */
  static async pauseTask(taskId, userId) {
    const db = getDatabase();
    const task = await db.get('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
    if (!task) throw new Error('Task not found or unauthorized');

    if (task.status !== TASK_STATUS.RUNNING) {
      throw new Error(`Cannot pause task with status ${task.status}. Must be in RUNNING state.`);
    }

    const runState = activeRuns.get(taskId);
    if (runState) {
      runState.isPaused = true;
    }

    await db.run('UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [
      TASK_STATUS.PAUSED,
      taskId,
    ]);

    await TaskOrchestrator.saveCheckpoint(taskId, null, 'TASK_PAUSED_BY_USER', {
      pausedAt: new Date().toISOString(),
    });

    await AuditService.logEvent({
      userId,
      taskId,
      eventType: 'TASK_PAUSED',
      policyDecision: 'USER_PAUSED',
    });

    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, { taskId, status: TASK_STATUS.PAUSED });

    return { success: true, taskId, status: TASK_STATUS.PAUSED };
  }

  /**
   * Resume an interrupted or paused task from its last valid checkpoint
   */
  static async resumeTask(taskId, userId) {
    const db = getDatabase();
    const task = await db.get('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
    if (!task) throw new Error('Task not found or unauthorized');

    if (task.status !== TASK_STATUS.PAUSED && task.status !== TASK_STATUS.FAILED) {
      throw new Error(`Cannot resume task in status ${task.status}. Must be PAUSED or FAILED.`);
    }

    const latestCheckpoint = await TaskOrchestrator.getLatestCheckpoint(taskId);
    console.log(`[ORCHESTRATOR] Resuming task ${taskId} from checkpoint:`, latestCheckpoint ? latestCheckpoint.checkpoint_name : 'No checkpoint found');

    await AuditService.logEvent({
      userId,
      taskId,
      eventType: 'TASK_RESUMED',
      policyDecision: 'USER_RESUMED',
    });

    // Asynchronously begin task execution from the next pending/interrupted subtask
    setImmediate(() => {
      TaskOrchestrator.executeTask(taskId, userId).catch((err) => {
        console.error(`[ORCHESTRATOR RESUME ERROR]: ${err.message}`);
      });
    });

    return {
      success: true,
      taskId,
      status: TASK_STATUS.RUNNING,
      resumedFromCheckpoint: latestCheckpoint ? latestCheckpoint.checkpoint_name : 'INITIAL',
    };
  }

  /**
   * Cancel an active or pending task
   */
  static async cancelTask(taskId, userId) {
    const db = getDatabase();
    const task = await db.get('SELECT * FROM tasks WHERE id = $1 AND user_id = $2', [taskId, userId]);
    if (!task) throw new Error('Task not found or unauthorized');

    if (task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.CANCELLED) {
      throw new Error(`Task is already in terminal state ${task.status}`);
    }

    const runState = activeRuns.get(taskId);
    if (runState) {
      runState.isCancelled = true;
      if (runState.context) {
        runState.context.close().catch(() => {});
      }
    }

    // Mark remaining subtasks as CANCELLED
    await db.run(
      "UPDATE subtasks SET status = 'CANCELLED' WHERE task_id = $1 AND status IN ('PENDING', 'RUNNING')",
      [taskId]
    );

    await db.run('UPDATE tasks SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [
      TASK_STATUS.CANCELLED,
      taskId,
    ]);

    await TaskOrchestrator.saveCheckpoint(taskId, null, 'TASK_CANCELLED_BY_USER', {
      cancelledAt: new Date().toISOString(),
    });

    await AuditService.logEvent({
      userId,
      taskId,
      eventType: 'TASK_CANCELLED',
      policyDecision: 'USER_CANCELLED',
    });

    emitToUser(userId, SOCKET_EVENTS.TASK_STATUS_CHANGED, { taskId, status: TASK_STATUS.CANCELLED });

    return { success: true, taskId, status: TASK_STATUS.CANCELLED };
  }

  /**
   * Idempotency Check: Verify if a task with this idempotency key already exists
   */
  static async checkIdempotency(userId, idempotencyKey) {
    if (!idempotencyKey) return null;
    const db = getDatabase();
    const existing = await db.get(
      'SELECT id, status, plan_json, created_at FROM tasks WHERE user_id = $1 AND idempotency_key = $2',
      [userId, idempotencyKey]
    );
    return existing || null;
  }
}

module.exports = {
  TaskOrchestrator,
  TASK_STATUS,
  SUBTASK_STATUS,
};
