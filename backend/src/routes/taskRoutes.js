const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { authenticateToken } = require('../middleware/auth');

// All task routes require authentication
router.use(authenticateToken);

router.post('/', taskController.createTask);
router.get('/', taskController.getUserTasks);
router.get('/:id', taskController.getTaskById);

// Phase 6: Persistent Execution, Recovery & Verification Routes
router.post('/:id/pause', taskController.pauseTask);
router.post('/:id/resume', taskController.resumeTask);
router.post('/:id/cancel', taskController.cancelTask);
router.get('/:id/checkpoints', taskController.getTaskCheckpoints);
router.get('/:id/verifications', taskController.getTaskVerifications);

module.exports = router;
