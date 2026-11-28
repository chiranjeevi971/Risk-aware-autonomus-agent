const approvalService = require('../services/approvalService');
const { getDatabase } = require('../config/db');

/**
 * Get all pending approvals for the authenticated user
 */
async function getPendingApprovals(req, res, next) {
  try {
    const db = getDatabase();
    const userId = req.user.id;

    const approvals = await db.all(
      `SELECT a.*, t.prompt as task_prompt, s.action_name, s.tool, s.target_url, s.description
       FROM human_approvals a
       JOIN tasks t ON a.task_id = t.id
       JOIN subtasks s ON a.subtask_id = s.id
       WHERE t.user_id = $1 AND a.status = 'PENDING'
       ORDER BY a.requested_at DESC`,
      [userId]
    );

    res.json({
      success: true,
      approvals: approvals.map(a => ({
        ...a,
        riskSummary: JSON.parse(a.risk_summary_json || '{}'),
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Submit user authorization decision (APPROVE or REJECT)
 */
async function submitDecision(req, res, next) {
  try {
    const { id } = req.params;
    const { decision, approvalToken, userFeedback, liveParameters } = req.body;

    if (!decision || !['APPROVED', 'REJECTED'].includes(decision.toUpperCase())) {
      return res.status(400).json({
        success: false,
        error: "Decision must be either 'APPROVED' or 'REJECTED'.",
      });
    }

    const result = await approvalService.processDecision({
      approvalId: id,
      decision: decision.toUpperCase(),
      token: approvalToken,
      userFeedback,
      liveParameters,
    });

    res.json(result);
  } catch (err) {
    res.status(400).json({
      success: false,
      error: err.message,
    });
  }
}

module.exports = {
  getPendingApprovals,
  submitDecision,
};
