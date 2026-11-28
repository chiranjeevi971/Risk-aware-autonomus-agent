const SecurityIncidentService = require('../services/securityIncidentService');
const PromptGuard = require('../security/promptGuard');

/**
 * Get logged security incidents
 */
async function getIncidents(req, res, next) {
  try {
    const { limit = 50, threatLevel, taskId } = req.query;
    const incidents = await SecurityIncidentService.getIncidents({
      limit: parseInt(limit, 10),
      threatLevel,
      taskId,
    });
    res.json({ success: true, count: incidents.length, incidents });
  } catch (err) {
    next(err);
  }
}

/**
 * Inspect text content for prompt injection and security vulnerabilities
 */
async function inspectContent(req, res, next) {
  try {
    const { content, contextType = 'prompt' } = req.body;
    if (!content) {
      return res.status(400).json({ success: false, error: 'Content is required for inspection.' });
    }

    let result;
    if (contextType === 'web_content') {
      result = PromptGuard.inspectWebContent(content);
    } else {
      result = PromptGuard.inspectPrompt(content);
    }

    res.json({ success: true, result });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getIncidents,
  inspectContent,
};
