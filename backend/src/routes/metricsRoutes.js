const express = require('express');
const router = express.Router();
const MetricsService = require('../services/metricsService');

// Prometheus scrape endpoint (plaintext)
router.get('/metrics', async (req, res, next) => {
  try {
    const prometheusText = await MetricsService.getPrometheusMetrics();
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(prometheusText);
  } catch (err) {
    next(err);
  }
});

// JSON health & telemetry endpoint
router.get('/api/metrics', async (req, res, next) => {
  try {
    const telemetry = await MetricsService.getJsonTelemetry();
    res.json({ success: true, telemetry });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
