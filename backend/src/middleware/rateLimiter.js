/**
 * In-Memory Sliding Window Rate Limiter Middleware (Module 9: Rate Limiting & DoS Defense)
 * Throttles excessive requests to prevent API flooding and brute-force prompt injection assaults.
 */

const requestCounts = new Map();
const WINDOW_MS = 60 * 1000; // 1 minute window
const MAX_REQUESTS_PER_WINDOW = 120; // 120 requests per minute

function rateLimiter(req, res, next) {
  // Exclude health check and tests
  if (req.path === '/api/health' || process.env.NODE_ENV === 'test_unlimited') {
    return next();
  }

  const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  let clientRecord = requestCounts.get(clientIp);

  if (!clientRecord || now - clientRecord.windowStart > WINDOW_MS) {
    clientRecord = { windowStart: now, count: 1 };
    requestCounts.set(clientIp, clientRecord);
    return next();
  }

  clientRecord.count++;

  if (clientRecord.count > MAX_REQUESTS_PER_WINDOW) {
    return res.status(429).json({
      success: false,
      error: 'Rate limit exceeded: Maximum 120 requests per minute allowed. Please throttle your requests.',
    });
  }

  next();
}

// Periodic cleanup of stale rate limiter entries (every 5 minutes)
const cleanupInterval = setInterval(() => {
  const now = Date.now();
  for (const [ip, record] of requestCounts.entries()) {
    if (now - record.windowStart > WINDOW_MS * 2) {
      requestCounts.delete(ip);
    }
  }
}, 5 * 60 * 1000);

if (cleanupInterval.unref) {
  cleanupInterval.unref(); // Ensure timer doesn't keep node event loop open in tests
}

module.exports = rateLimiter;
