require('dotenv').config({ path: require('path').resolve(__dirname, '../../../.env') });

module.exports = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  JWT_SECRET: process.env.JWT_SECRET || 'super_secret_jwt_key_min_32_characters_long_for_security',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '24h',
  APPROVAL_TOKEN_SECRET: process.env.APPROVAL_TOKEN_SECRET || 'super_secret_approval_signing_key_987654321',
  SERVICE_API_KEY: process.env.SERVICE_API_KEY || 'risk-aware-agent-internal-service-key-2026',
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://localhost:8000',
  MOCK_SITES_URL: process.env.MOCK_SITES_URL || 'http://localhost:4000',

  // Risk Engine Threshold Defaults
  DEFAULT_RISK_THRESHOLDS: {
    LOW: parseInt(process.env.RISK_THRESHOLD_LOW, 10) || 30,
    HIGH: parseInt(process.env.RISK_THRESHOLD_HIGH, 10) || 60,
  },
  DEFAULT_WEIGHTS: {
    financial: parseFloat(process.env.WEIGHT_FINANCIAL) || 0.30,
    reversibility: parseFloat(process.env.WEIGHT_REVERSIBILITY) || 0.25,
    ambiguity: parseFloat(process.env.WEIGHT_AMBIGUITY) || 0.15,
    data_sensitivity: parseFloat(process.env.WEIGHT_DATA_SENSITIVITY) || 0.20,
    uncertainty: parseFloat(process.env.WEIGHT_UNCERTAINTY) || 0.10,
  },

  // Task Statuses
  TASK_STATUS: {
    PENDING: 'PENDING',
    PLANNING: 'PLANNING',
    RISK_ASSESSMENT: 'RISK_ASSESSMENT',
    AWAITING_APPROVAL: 'AWAITING_APPROVAL',
    RUNNING: 'RUNNING',
    PAUSED: 'PAUSED',
    COMPLETED: 'COMPLETED',
    FAILED: 'FAILED',
    REJECTED: 'REJECTED',
    CANCELLED: 'CANCELLED',
  },

  // Socket Events
  SOCKET_EVENTS: {
    CONNECT: 'connect',
    DISCONNECT: 'disconnect',
    JOIN_TASK: 'task:join',
    LEAVE_TASK: 'task:leave',
    TASK_STATUS_CHANGED: 'task:status_changed',
    PLAN_GENERATED: 'plan:generated',
    RISK_EVALUATED: 'risk:evaluated',
    APPROVAL_REQUESTED: 'approval:requested',
    APPROVAL_DECISION: 'approval:decision',
    ACTION_EXECUTING: 'action:executing',
    ACTION_SCREENSHOT: 'action:screenshot',
    ACTION_COMPLETED: 'action:completed',
    ACTION_FAILED: 'action:failed',
    VERIFICATION_RESULT: 'verification:result',
  },
};
