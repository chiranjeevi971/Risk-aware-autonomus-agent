const express = require('express');
const router = express.Router();
const evaluationController = require('../controllers/evaluationController');
const { authenticateToken } = require('../middleware/auth');

// All evaluation endpoints require authenticated session
router.use(authenticateToken);

router.get('/scenarios', evaluationController.getScenarios);
router.get('/metrics', evaluationController.getMetrics);
router.get('/chart-data', evaluationController.getChartData);
router.post('/run-scenario', evaluationController.runInteractiveScenario);
router.post('/rerun-all', evaluationController.reRunAllBenchmarks);

module.exports = router;
