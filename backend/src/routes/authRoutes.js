const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { validateRegister, validateLogin, validatePreferences } = require('../middleware/validator');

// Public routes
router.post('/register', validateRegister, authController.register);
router.post('/login', validateLogin, authController.login);

// Protected routes (JWT required)
router.get('/me', authenticateToken, authController.getMe);
router.put('/preferences', authenticateToken, validatePreferences, authController.updatePreferences);

module.exports = router;
