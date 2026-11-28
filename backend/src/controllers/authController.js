const { v4: uuidv4 } = require('uuid');
const { getDatabase } = require('../config/db');
const { hashPassword, comparePassword, signToken } = require('../utils/crypto');
const { DEFAULT_RISK_THRESHOLDS, DEFAULT_WEIGHTS } = require('../config/constants');

/**
 * Register a new user
 */
async function register(req, res, next) {
  try {
    const { email, password, fullName } = req.body;
    const db = getDatabase();

    // Check if user already exists
    const existing = await db.get('SELECT id FROM users WHERE email = $1', [email.toLowerCase().trim()]);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists.',
      });
    }

    const hashedPassword = await hashPassword(password);
    const userId = 'usr-' + uuidv4();
    const prefId = 'pref-' + uuidv4();
    const normalizedEmail = email.toLowerCase().trim();

    // Insert user
    await db.run(
      'INSERT INTO users (id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5)',
      [userId, normalizedEmail, hashedPassword, fullName.trim(), 'user']
    );

    // Insert default user safety preferences
    const defaultWeightsStr = JSON.stringify(DEFAULT_WEIGHTS);
    await db.run(
      'INSERT INTO user_preferences (id, user_id, risk_threshold_low, risk_threshold_high, weights_json) VALUES ($1, $2, $3, $4, $5)',
      [prefId, userId, DEFAULT_RISK_THRESHOLDS.LOW, DEFAULT_RISK_THRESHOLDS.HIGH, defaultWeightsStr]
    );

    const token = signToken({ userId, email: normalizedEmail, role: 'user' });

    res.status(201).json({
      success: true,
      message: 'User registered successfully.',
      token,
      user: {
        id: userId,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: 'user',
      },
      preferences: {
        riskThresholdLow: DEFAULT_RISK_THRESHOLDS.LOW,
        riskThresholdHigh: DEFAULT_RISK_THRESHOLDS.HIGH,
        weights: DEFAULT_WEIGHTS,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Log in an existing user
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const db = getDatabase();
    const normalizedEmail = email.toLowerCase().trim();

    const user = await db.get(
      'SELECT id, email, password_hash, full_name, role FROM users WHERE email = $1',
      [normalizedEmail]
    );

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
    }

    // Fetch user preferences
    let preferences = await db.get(
      'SELECT risk_threshold_low, risk_threshold_high, weights_json FROM user_preferences WHERE user_id = $1',
      [user.id]
    );

    if (!preferences) {
      // Auto-create preferences if missing
      const prefId = 'pref-' + uuidv4();
      const defaultWeightsStr = JSON.stringify(DEFAULT_WEIGHTS);
      await db.run(
        'INSERT INTO user_preferences (id, user_id, risk_threshold_low, risk_threshold_high, weights_json) VALUES ($1, $2, $3, $4, $5)',
        [prefId, user.id, DEFAULT_RISK_THRESHOLDS.LOW, DEFAULT_RISK_THRESHOLDS.HIGH, defaultWeightsStr]
      );
      preferences = {
        risk_threshold_low: DEFAULT_RISK_THRESHOLDS.LOW,
        risk_threshold_high: DEFAULT_RISK_THRESHOLDS.HIGH,
        weights_json: defaultWeightsStr,
      };
    }

    let parsedWeights = DEFAULT_WEIGHTS;
    try {
      parsedWeights = JSON.parse(preferences.weights_json);
    } catch (e) {}

    const token = signToken({ userId: user.id, email: user.email, role: user.role });

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
      },
      preferences: {
        riskThresholdLow: preferences.risk_threshold_low,
        riskThresholdHigh: preferences.risk_threshold_high,
        weights: parsedWeights,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Get current authenticated user profile and safety preferences
 */
async function getMe(req, res, next) {
  try {
    const db = getDatabase();
    const user = await db.get(
      'SELECT id, email, full_name, role, created_at FROM users WHERE id = $1',
      [req.user.id]
    );

    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found.' });
    }

    const preferences = await db.get(
      'SELECT risk_threshold_low, risk_threshold_high, weights_json FROM user_preferences WHERE user_id = $1',
      [user.id]
    );

    let parsedWeights = DEFAULT_WEIGHTS;
    if (preferences && preferences.weights_json) {
      try {
        parsedWeights = JSON.parse(preferences.weights_json);
      } catch (e) {}
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        createdAt: user.created_at,
      },
      preferences: {
        riskThresholdLow: preferences ? preferences.risk_threshold_low : DEFAULT_RISK_THRESHOLDS.LOW,
        riskThresholdHigh: preferences ? preferences.risk_threshold_high : DEFAULT_RISK_THRESHOLDS.HIGH,
        weights: parsedWeights,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Update user risk thresholds and weighting parameters
 */
async function updatePreferences(req, res, next) {
  try {
    const { riskThresholdLow, riskThresholdHigh, weights } = req.body;
    const db = getDatabase();

    const existing = await db.get('SELECT * FROM user_preferences WHERE user_id = $1', [req.user.id]);

    const newLow = riskThresholdLow !== undefined ? riskThresholdLow : (existing ? existing.risk_threshold_low : DEFAULT_RISK_THRESHOLDS.LOW);
    const newHigh = riskThresholdHigh !== undefined ? riskThresholdHigh : (existing ? existing.risk_threshold_high : DEFAULT_RISK_THRESHOLDS.HIGH);
    const newWeights = weights !== undefined ? JSON.stringify(weights) : (existing ? existing.weights_json : JSON.stringify(DEFAULT_WEIGHTS));

    if (existing) {
      await db.run(
        'UPDATE user_preferences SET risk_threshold_low = $1, risk_threshold_high = $2, weights_json = $3, updated_at = CURRENT_TIMESTAMP WHERE user_id = $4',
        [newLow, newHigh, newWeights, req.user.id]
      );
    } else {
      const prefId = 'pref-' + uuidv4();
      await db.run(
        'INSERT INTO user_preferences (id, user_id, risk_threshold_low, risk_threshold_high, weights_json) VALUES ($1, $2, $3, $4, $5)',
        [prefId, req.user.id, newLow, newHigh, newWeights]
      );
    }

    res.json({
      success: true,
      message: 'Preferences updated successfully.',
      preferences: {
        riskThresholdLow: newLow,
        riskThresholdHigh: newHigh,
        weights: typeof newWeights === 'string' ? JSON.parse(newWeights) : newWeights,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  getMe,
  updatePreferences,
};
