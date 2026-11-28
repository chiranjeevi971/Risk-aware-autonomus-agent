const express = require('express');
const router = express.Router();
const securityController = require('../controllers/securityController');
const { authenticateToken } = require('../middleware/auth');

// All security routes require authentication
router.use(authenticateToken);

router.get('/incidents', securityController.getIncidents);
router.post('/inspect', securityController.inspectContent);

module.exports = router;
