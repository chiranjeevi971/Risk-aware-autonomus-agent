const express = require('express');
const router = express.Router();
const approvalController = require('../controllers/approvalController');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/pending', approvalController.getPendingApprovals);
router.post('/:id/decide', approvalController.submitDecision);
router.post('/:id/decision', approvalController.submitDecision);

module.exports = router;
