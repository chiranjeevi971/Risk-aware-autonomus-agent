const AuditService = require('../services/auditService');

/**
 * Get filtered audit logs
 */
async function getLogs(req, res, next) {
  try {
    const { taskId, eventType, limit = 50, offset = 0 } = req.query;
    const userId = req.user?.id;
    const logs = await AuditService.getLogs({
      userId,
      taskId,
      eventType,
      limit,
      offset,
    });
    res.json({ success: true, count: logs.length, logs });
  } catch (err) {
    next(err);
  }
}

/**
 * Get aggregate safety and HITL intervention analytics
 */
async function getSafetyAnalytics(req, res, next) {
  try {
    const userId = req.query.all === 'true' && req.user?.role === 'admin' ? null : req.user?.id;
    const analytics = await AuditService.getSafetyAnalytics(userId);
    res.json({ success: true, analytics });
  } catch (err) {
    next(err);
  }
}

/**
 * Get Explainable AI (XAI) decision breakdown for a task
 */
async function getTaskXAI(req, res, next) {
  try {
    const { id } = req.params;
    const xai = await AuditService.getTaskXAI(id);
    if (!xai) {
      return res.status(404).json({ success: false, error: `Task ${id} not found.` });
    }
    res.json({ success: true, xai });
  } catch (err) {
    next(err);
  }
}

/**
 * Export audit report as CSV or JSON download
 */
async function exportTaskReport(req, res, next) {
  try {
    const { id } = req.params;
    const { format = 'json' } = req.query;
    const userId = req.user?.id;

    if (format.toLowerCase() === 'csv') {
      const csvContent = await AuditService.exportTaskReportCSV(id);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="task-audit-${id}.csv"`);
      return res.status(200).send(csvContent);
    }

    const jsonReport = await AuditService.exportTaskReportJSON(id, userId);
    if (!jsonReport) {
      return res.status(404).json({ success: false, error: `Task ${id} not found.` });
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="task-audit-${id}.json"`);
    return res.status(200).json(jsonReport);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getLogs,
  getSafetyAnalytics,
  getTaskXAI,
  exportTaskReport,
};
