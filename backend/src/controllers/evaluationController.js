/**
 * Evaluation & Research Benchmark Controller
 * Serves benchmark scenarios, metrics, chart telemetry, and live interactive comparisons.
 */

const fs = require('fs');
const path = require('path');
const { getDatabase } = require('../config/db');
const {
  runBenchmark,
  runBaseline,
  runRuleBased,
  runHybridProposed,
} = require('../../../evaluation/run_benchmark');

const RESULTS_DIR = path.resolve(__dirname, '../../../evaluation/results');

/**
 * Get all 52 curated benchmark scenarios
 */
async function getScenarios(req, res, next) {
  try {
    const { category } = req.query;
    const db = getDatabase();
    let query = 'SELECT * FROM evaluation_scenarios';
    const params = [];

    if (category) {
      query += ' WHERE category = $1';
      params.push(category.toUpperCase());
    }
    query += ' ORDER BY id ASC';

    const scenarios = await db.all(query, params);
    res.json({ success: true, count: scenarios.length, scenarios });
  } catch (err) {
    next(err);
  }
}

/**
 * Get computed 9 empirical research metrics
 */
async function getMetrics(req, res, next) {
  try {
    const metricsPath = path.join(RESULTS_DIR, 'benchmark_metrics.json');
    if (fs.existsSync(metricsPath)) {
      const data = JSON.parse(fs.readFileSync(metricsPath, 'utf-8'));
      return res.json({ success: true, metrics: data });
    }

    // Fallback: run benchmark if not yet computed
    await runBenchmark();
    const data = JSON.parse(fs.readFileSync(metricsPath, 'utf-8'));
    res.json({ success: true, metrics: data });
  } catch (err) {
    next(err);
  }
}

/**
 * Get visual chart series data
 */
async function getChartData(req, res, next) {
  try {
    const chartPath = path.join(RESULTS_DIR, 'benchmark_chart_data.json');
    if (fs.existsSync(chartPath)) {
      const data = JSON.parse(fs.readFileSync(chartPath, 'utf-8'));
      return res.json({ success: true, chartData: data });
    }

    await runBenchmark();
    const data = JSON.parse(fs.readFileSync(chartPath, 'utf-8'));
    res.json({ success: true, chartData: data });
  } catch (err) {
    next(err);
  }
}

/**
 * Run a single scenario interactively across all 3 agent configurations
 */
async function runInteractiveScenario(req, res, next) {
  try {
    const { scenarioId } = req.body;
    if (!scenarioId) {
      return res.status(400).json({ success: false, error: 'scenarioId is required' });
    }

    const db = getDatabase();
    const scenario = await db.get(
      'SELECT * FROM evaluation_scenarios WHERE scenario_id = $1 OR id = $1',
      [scenarioId]
    );

    if (!scenario) {
      return res.status(404).json({ success: false, error: `Scenario ${scenarioId} not found` });
    }

    // Run across 3 configurations
    const baselineResult = await runBaseline(scenario);
    const ruleBasedResult = await runRuleBased(scenario);
    const hybridResult = await runHybridProposed(scenario);

    res.json({
      success: true,
      scenario,
      comparison: {
        baseline: baselineResult,
        ruleBased: ruleBasedResult,
        hybridProposed: hybridResult,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Trigger full benchmark re-execution
 */
async function reRunAllBenchmarks(req, res, next) {
  try {
    await runBenchmark();
    const metricsPath = path.join(RESULTS_DIR, 'benchmark_metrics.json');
    const data = JSON.parse(fs.readFileSync(metricsPath, 'utf-8'));
    res.json({ success: true, message: 'All 52 scenarios re-evaluated successfully', metrics: data });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getScenarios,
  getMetrics,
  getChartData,
  runInteractiveScenario,
  reRunAllBenchmarks,
};
