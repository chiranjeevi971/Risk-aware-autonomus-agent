const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { JWT_SECRET, JWT_EXPIRES_IN, APPROVAL_TOKEN_SECRET } = require('../config/constants');

/**
 * Hash a plain text password using bcrypt
 */
async function hashPassword(plainTextPassword) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(plainTextPassword, salt);
}

/**
 * Compare plain text password with stored bcrypt hash
 */
async function comparePassword(plainTextPassword, hashedPassword) {
  return bcrypt.compare(plainTextPassword, hashedPassword);
}

/**
 * Generate a signed JWT for an authenticated user
 */
function signToken(payload, expiresIn = JWT_EXPIRES_IN) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
}

/**
 * Verify and decode a JWT token
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

/**
 * Generate a cryptographically secure approval token
 */
function generateApprovalToken(taskId, subtaskId, parametersHash) {
  const payload = {
    taskId,
    subtaskId,
    parametersHash,
    nonce: crypto.randomBytes(16).toString('hex'),
    createdAt: Date.now(),
  };
  return jwt.sign(payload, APPROVAL_TOKEN_SECRET, { expiresIn: '15m' });
}

/**
 * Verify an approval token
 */
function verifyApprovalToken(token) {
  try {
    return jwt.verify(token, APPROVAL_TOKEN_SECRET);
  } catch (err) {
    return null;
  }
}

/**
 * Compute SHA-256 hash of action parameters for TOCTOU prevention
 */
function hashParameters(parameters) {
  const serialized = typeof parameters === 'string' ? parameters : JSON.stringify(parameters, Object.keys(parameters).sort());
  return crypto.createHash('sha256').update(serialized).digest('hex');
}

module.exports = {
  hashPassword,
  comparePassword,
  signToken,
  verifyToken,
  generateApprovalToken,
  verifyApprovalToken,
  hashParameters,
};
