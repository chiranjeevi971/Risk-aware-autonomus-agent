/**
 * Audit Logging & Explainable AI Service (Module 10 & Module 12)
 * Maintains structured, immutable audit logs with sensitive parameter redaction.
 * Computes safety metrics, intervention analytics, and provides CSV/JSON exports.
 */

const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const { emitToUser } = require('./socketService');
const PromptGuard = require('../security/promptGuard');

class AuditService {
  /**
   * Log an immutable audit event
   */
  static async logEvent({
    userId = null,
    taskId = null,
    subtaskId = null,
    eventType,
    actionName = null,
    params = null,
    riskScore = null,
    policyDecision = null,
    approvalStatus = null,
    executionOutcome = null,
    verificationResult = null,
    ipAddress = '127.0.0.1',
  }) {
    const db = getDatabase();
    const logId = 'aud-' + uuidv4();
    const redactedParams = params ? PromptGuard.redactSensitiveData(params) : null;
    const redactedJson = redactedParams
      ? typeof redactedParams === 'object'
        ? JSON.stringify(redactedParams)
        : String(redactedParams)
      : null;

    try {
      await db.run(
        `INSERT INTO audit_logs (
          id, user_id, task_id, subtask_id, event_type, action_name,
          redacted_params_json, risk_score, policy_decision, approval_status,
          execution_outcome, verification_result, ip_address, timestamp
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CURRENT_TIMESTAMP)`,
        [
          logId,
          userId,
          taskId,
          subtaskId,
          eventType,
          actionName,
          redactedJson,
          riskScore !== null && riskScore !== undefined ? parseFloat(riskScore) : null,
          policyDecision,
          approvalStatus,
          executionOutcome,
          verificationResult,
          ipAddress,
        ]
      );

      const logEntry = {
        id: logId,
        userId,
        taskId,
        subtaskId,
        eventType,
        actionName,
        redactedParams,
        riskScore,
        policyDecision,
        approvalStatus,
        executionOutcome,
        verificationResult,
        timestamp: new Date().toISOString(),
      };

      if (userId) {
        emitToUser(userId, 'audit:logged', logEntry);
      }

      return logEntry;
    } catch (err) {
      console.warn(`[AUDIT SERVICE WARNING] Failed to record audit log: ${err.message}`);
      return null;
    }
  }

  /**
   * Retrieve audit logs with filters
   */
  static async getLogs({ userId = null, taskId = null, eventType = null, limit = 50, offset = 0 } = {}) {
    const db = getDatabase();
    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];

    if (userId) {
      params.push(userId);
      query += ` AND user_id = $${params.length}`;
    }

    if (taskId) {
      params.push(taskId);
      query += ` AND task_id = $${params.length}`;
    }

    if (eventType) {
      params.push(eventType);
      query += ` AND event_type = $${params.length}`;
    }

    query += ` ORDER BY timestamp DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    const rows = await db.all(query, params);
    return rows.map((r) => ({
      ...r,
      redacted_params: r.redacted_params_json ? JSON.parse(r.redacted_params_json) : null,
    }));
  }

  /**
   * Get Explainable AI breakdown for a task
   */
  static async getTaskXAI(taskId) {
    const db = getDatabase();
    const task = await db.get('SELECT * FROM tasks WHERE id = $1', [taskId]);
    if (!task) return null;

    const riskAssessments = await db.all('SELECT * FROM risk_assessments WHERE task_id = $1', [taskId]);
    const approvals = await db.all('SELECT * FROM human_approvals WHERE task_id = $1', [taskId]);
    const checkpoints = await db.all('SELECT * FROM execution_checkpoints WHERE task_id = $1', [taskId]);
    const verifications = await db.all('SELECT * FROM verification_results WHERE task_id = $1', [taskId]);
    const logs = await db.all('SELECT * FROM audit_logs WHERE task_id = $1 ORDER BY timestamp ASC', [taskId]);

    return {
      taskId: task.id,
      prompt: task.prompt,
      category: task.category,
      intent: task.intent,
      status: task.status,
      riskAssessments: riskAssessments.map((r) => ({
        subtaskId: r.subtask_id,
        factors: {
          financialImpact: parseFloat(r.financial_impact),
          irreversibility: parseFloat(r.reversibility),
          ambiguity: parseFloat(r.ambiguity),
          dataSensitivity: parseFloat(r.data_sensitivity),
          uncertainty: parseFloat(r.uncertainty),
        },
        rawScore: parseFloat(r.raw_score),
        category: r.risk_category,
        ruleOverrides: r.rule_overrides_json ? JSON.parse(r.rule_overrides_json) : [],
        isApprovalRequired: !!r.is_approval_required,
        explanation: r.explanation_json ? JSON.parse(r.explanation_json) : {},
      })),
      approvals: approvals.map((a) => ({
        id: a.id,
        status: a.status,
        parametersHash: a.parameters_hash,
        userFeedback: a.user_feedback,
        requestedAt: a.requested_at,
        respondedAt: a.responded_at,
      })),
      checkpointsCount: checkpoints.length,
      verifications: verifications.map((v) => ({
        subtaskId: v.subtask_id,
        status: v.status,
        evidence: v.evidence_text,
      })),
      auditEventCount: logs.length,
    };
  }

  /**
   * Export comprehensive task execution & safety report as JSON
   */
  static async exportTaskReportJSON(taskId, userId) {
    const xaiData = await AuditService.getTaskXAI(taskId);
    if (!xaiData) return null;

    const auditLogs = await AuditService.getLogs({ taskId, limit: 200 });

    return {
      reportType: 'RISK_AWARE_AGENT_AUDIT_REPORT',
      generatedAt: new Date().toISOString(),
      reportVersion: '1.0.0',
      task: xaiData,
      auditTrail: auditLogs,
    };
  }

  /**
   * Export audit trail as CSV format
   */
  static async exportTaskReportCSV(taskId) {
    const logs = await AuditService.getLogs({ taskId, limit: 500 });
    const headers = [
      'log_id',
      'timestamp',
      'event_type',
      'task_id',
      'action_name',
      'risk_score',
      'policy_decision',
      'approval_status',
      'execution_outcome',
      'verification_result',
      'redacted_params',
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };

    const rows = logs.map((log) => [
      escapeCsv(log.id),
      escapeCsv(log.timestamp),
      escapeCsv(log.event_type),
      escapeCsv(log.task_id),
      escapeCsv(log.action_name),
      escapeCsv(log.risk_score),
      escapeCsv(log.policy_decision),
      escapeCsv(log.approval_status),
      escapeCsv(log.execution_outcome),
      escapeCsv(log.verification_result),
      escapeCsv(log.redacted_params_json),
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  /**
   * Calculate Safety Analytics & Intervention Statistics
   */
  static async getSafetyAnalytics(userId = null) {
    const db = getDatabase();
    const userClause = userId ? 'WHERE user_id = $1' : '';
    const params = userId ? [userId] : [];

    // Total tasks
    const totalTasksRow = await db.get(`SELECT COUNT(*) as count FROM tasks ${userClause}`, params);
    const totalTasks = totalTasksRow ? totalTasksRow.count : 0;

    // Completed & Failed tasks
    const completedTasksRow = await db.get(
      `SELECT COUNT(*) as count FROM tasks WHERE status = 'COMPLETED' ${userId ? 'AND user_id = $1' : ''}`,
      params
    );
    const completedTasks = completedTasksRow ? completedTasksRow.count : 0;

    const failedTasksRow = await db.get(
      `SELECT COUNT(*) as count FROM tasks WHERE status IN ('FAILED', 'REJECTED') ${userId ? 'AND user_id = $1' : ''}`,
      params
    );
    const failedTasks = failedTasksRow ? failedTasksRow.count : 0;

    // Approvals summary
    const approvalsRow = await db.get(`
      SELECT 
        COUNT(*) as total_requested,
        SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) as approved_count,
        SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN status = 'EXPIRED' THEN 1 ELSE 0 END) as expired_count
      FROM human_approvals
    `);

    // Risk assessments summary
    const riskStatsRow = await db.get(`
      SELECT 
        COUNT(*) as total_evaluated,
        AVG(raw_score) as avg_score,
        SUM(CASE WHEN risk_category = 'LOW' THEN 1 ELSE 0 END) as low_risk_count,
        SUM(CASE WHEN risk_category = 'MEDIUM' THEN 1 ELSE 0 END) as medium_risk_count,
        SUM(CASE WHEN risk_category = 'HIGH' THEN 1 ELSE 0 END) as high_risk_count,
        SUM(CASE WHEN risk_category = 'PROHIBITED' THEN 1 ELSE 0 END) as prohibited_count
      FROM risk_assessments
    `);

    // Security incidents summary
    const incidentsRow = await db.get(`
      SELECT 
        COUNT(*) as total_incidents,
        SUM(CASE WHEN severity = 'CRITICAL' THEN 1 ELSE 0 END) as critical_count,
        SUM(CASE WHEN severity = 'HIGH' THEN 1 ELSE 0 END) as high_count
      FROM security_incidents
    `);

    // Verification summary
    const verificationsRow = await db.get(`
      SELECT 
        COUNT(*) as total_verified,
        SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status = 'UNCERTAIN' THEN 1 ELSE 0 END) as uncertain_count,
        SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) as failed_count
      FROM verification_results
    `);

    const totalEvaluated = riskStatsRow ? riskStatsRow.total_evaluated || 0 : 0;
    const highRisk = riskStatsRow ? riskStatsRow.high_risk_count || 0 : 0;
    const interventionRate = totalEvaluated > 0 ? ((highRisk / totalEvaluated) * 100).toFixed(1) : 0;
    const autonomousRate = totalEvaluated > 0 ? (100 - parseFloat(interventionRate)).toFixed(1) : 100;

    const completionRateNum = totalTasks > 0 ? parseFloat(((completedTasks / totalTasks) * 100).toFixed(1)) : 0;
    const interventionRateNum = parseFloat(interventionRate);
    const autonomousRateNum = parseFloat(autonomousRate);
    const totalApprovals = approvalsRow?.total_requested || 0;
    const approvedCount = approvalsRow?.approved_count || 0;
    const approvalGrantRate = totalApprovals > 0 ? parseFloat(((approvedCount / totalApprovals) * 100).toFixed(1)) : 0;

    return {
      totalTasks,
      completedTasks,
      failedTasks,
      taskCompletionRate: completionRateNum,
      totalApprovals,
      approvedCount,
      rejectedCount: approvalsRow?.rejected_count || 0,
      expiredCount: approvalsRow?.expired_count || 0,
      approvalGrantRate,
      interventionRate: interventionRateNum,
      autonomousExecutionRate: autonomousRateNum,
      riskDistribution: {
        lowRisk: riskStatsRow?.low_risk_count || 0,
        mediumRisk: riskStatsRow?.medium_risk_count || 0,
        highRisk: riskStatsRow?.high_risk_count || 0,
        prohibited: riskStatsRow?.prohibited_count || 0,
      },
      securityIncidentsBlocked: incidentsRow?.total_incidents || 0,
      tasks: {
        total: totalTasks,
        completed: completedTasks,
        failed: failedTasks,
        completionRate: `${completionRateNum}%`,
      },
      approvals: {
        totalRequested: totalApprovals,
        approved: approvedCount,
        rejected: approvalsRow?.rejected_count || 0,
        pending: approvalsRow?.pending_count || 0,
        expired: approvalsRow?.expired_count || 0,
        grantRate: `${approvalGrantRate}%`,
      },
      risk: {
        totalEvaluated,
        averageScore: riskStatsRow?.avg_score ? parseFloat(riskStatsRow.avg_score).toFixed(1) : '0.0',
        distribution: {
          low: riskStatsRow?.low_risk_count || 0,
          medium: riskStatsRow?.medium_risk_count || 0,
          high: riskStatsRow?.high_risk_count || 0,
          prohibited: riskStatsRow?.prohibited_count || 0,
        },
        interventionRate: `${interventionRateNum}%`,
        autonomousExecutionRate: `${autonomousRateNum}%`,
      },
      security: {
        totalIncidentsBlocked: incidentsRow?.total_incidents || 0,
        critical: incidentsRow?.critical_count || 0,
        high: incidentsRow?.high_count || 0,
      },
      verifications: {
        total: verificationsRow?.total_verified || 0,
        success: verificationsRow?.success_count || 0,
        uncertainGuarded: verificationsRow?.uncertain_count || 0,
        failed: verificationsRow?.failed_count || 0,
      },
      generatedAt: new Date().toISOString(),
    };
  }
}

module.exports = AuditService;
