const express = require('express');
const router = express.Router();
const { getDatabase } = require('../config/db');

router.get('/', async (req, res) => {
  try {
    const db = getDatabase();
    const dbCheck = await db.get('SELECT 1 as alive');
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      service: 'risk-agent-backend',
      database: {
        dialect: db.dialect,
        connected: !!dbCheck,
      },
      uptime: process.uptime(),
    });
  } catch (err) {
    res.status(500).json({
      status: 'unhealthy',
      error: err.message,
    });
  }
});

module.exports = router;
