/**
 * Input Validation Middleware
 */

function validateRegister(req, res, next) {
  const { email, password, fullName } = req.body;

  if (!email || typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ success: false, error: 'A valid email address is required.' });
  }

  if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
    return res.status(400).json({ success: false, error: 'Full name must be at least 2 characters.' });
  }

  if (!password || typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      success: false,
      error: 'Password must be at least 8 characters long.',
    });
  }

  // Password complexity check
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /[0-9]/.test(password);
  if (!hasUpper || !hasLower || !hasDigit) {
    return res.status(400).json({
      success: false,
      error: 'Password must contain at least one uppercase letter, one lowercase letter, and one number.',
    });
  }

  next();
}

function validateLogin(req, res, next) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      error: 'Email and password are required.',
    });
  }

  next();
}

function validatePreferences(req, res, next) {
  const { riskThresholdLow, riskThresholdHigh, weights } = req.body;

  if (riskThresholdLow !== undefined) {
    if (typeof riskThresholdLow !== 'number' || riskThresholdLow < 0 || riskThresholdLow > 100) {
      return res.status(400).json({
        success: false,
        error: 'riskThresholdLow must be a number between 0 and 100.',
      });
    }
  }

  if (riskThresholdHigh !== undefined) {
    if (typeof riskThresholdHigh !== 'number' || riskThresholdHigh < 0 || riskThresholdHigh > 100) {
      return res.status(400).json({
        success: false,
        error: 'riskThresholdHigh must be a number between 0 and 100.',
      });
    }
  }

  if (riskThresholdLow !== undefined && riskThresholdHigh !== undefined) {
    if (riskThresholdLow >= riskThresholdHigh) {
      return res.status(400).json({
        success: false,
        error: 'riskThresholdLow must be strictly less than riskThresholdHigh.',
      });
    }
  }

  if (weights !== undefined) {
    if (typeof weights !== 'object' || weights === null) {
      return res.status(400).json({
        success: false,
        error: 'weights must be a valid object with financial, reversibility, ambiguity, data_sensitivity, and uncertainty.',
      });
    }
  }

  next();
}

module.exports = {
  validateRegister,
  validateLogin,
  validatePreferences,
};
