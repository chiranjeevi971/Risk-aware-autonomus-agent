const express = require('express');
const router = express.Router();
const auditController = require('../controllers/auditController');
const { authenticateToken } = require('../middleware/auth');

// All audit routes require authentication
router.use(authenticateToken);

router.get('/logs', auditController.getLogs);
router.get('/analytics', auditController.getSafetyAnalytics);
router.get('/tasks/:id/xai', auditController.getTaskXAI);
router.get('/tasks/:id/export', auditController.exportTaskReport);

module.exports = router;
