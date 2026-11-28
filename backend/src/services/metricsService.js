/**
 * System Observability & Telemetry Metrics Service
 * Collects runtime performance, database statistics, security incidents,
 * and outputs Prometheus-compatible exposition format.
 */

const os = require('os');
const { getDatabase } = require('../config/db');

let requestCounter = 0;
const statusCounters = { '2xx': 0, '4xx': 0, '5xx': 0 };

class MetricsService {
  /**
   * Track an incoming HTTP request
   */
  static recordRequest(status) {
    requestCounter++;
    if (status >= 500) statusCounters['5xx']++;
    else if (status >= 400) statusCounters['4xx']++;
    else statusCounters['2xx']++;
  }

  /**
   * Generate Prometheus formatted exposition metrics
   */
  static async getPrometheusMetrics() {
    const db = getDatabase();

    // Query database metrics
    let totalTasks = 0;
    let completedTasks = 0;
    let failedTasks = 0;
    let activeTasks = 0;
    let approvalsCount = { APPROVED: 0, REJECTED: 0, PENDING: 0, EXPIRED: 0 };
    let incidentCount = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };

    try {
      const taskRows = await db.all('SELECT status, COUNT(*) as c FROM tasks GROUP BY status');
      for (const row of taskRows) {
        if (row.status === 'COMPLETED') completedTasks = row.c;
        else if (row.status === 'FAILED') failedTasks = row.c;
        else if (['RUNNING', 'PLANNING', 'RISK_ASSESSMENT'].includes(row.status)) activeTasks += row.c;
        totalTasks += row.c;
      }

      const approvalRows = await db.all('SELECT status, COUNT(*) as c FROM human_approvals GROUP BY status');
      for (const row of approvalRows) {
        if (approvalsCount[row.status] !== undefined) {
          approvalsCount[row.status] = row.c;
        }
      }

      const incidentRows = await db.all('SELECT severity, COUNT(*) as c FROM security_incidents GROUP BY severity');
      for (const row of incidentRows) {
        if (incidentCount[row.severity] !== undefined) {
          incidentCount[row.severity] = row.c;
        }
      }
    } catch (e) {
      // Non-blocking if DB not yet queried
    }

    const memUsage = process.memoryUsage();
    const uptime = process.uptime();

    const lines = [
      '# HELP http_requests_total Total number of HTTP requests processed',
      '# TYPE http_requests_total counter',
      `http_requests_total{status="2xx"} ${statusCounters['2xx']}`,
      `http_requests_total{status="4xx"} ${statusCounters['4xx']}`,
      `http_requests_total{status="5xx"} ${statusCounters['5xx']}`,
      '',
      '# HELP agent_tasks_total Total tasks processed by orchestrator',
      '# TYPE agent_tasks_total gauge',
      `agent_tasks_total{status="completed"} ${completedTasks}`,
      `agent_tasks_total{status="failed"} ${failedTasks}`,
      `agent_tasks_total{status="active"} ${activeTasks}`,
      `agent_tasks_total{status="all"} ${totalTasks}`,
      '',
      '# HELP hitl_approvals_total Human-in-the-loop approvals by resolution',
      '# TYPE hitl_approvals_total gauge',
      `hitl_approvals_total{status="approved"} ${approvalsCount.APPROVED}`,
      `hitl_approvals_total{status="rejected"} ${approvalsCount.REJECTED}`,
      `hitl_approvals_total{status="pending"} ${approvalsCount.PENDING}`,
      `hitl_approvals_total{status="expired"} ${approvalsCount.EXPIRED}`,
      '',
      '# HELP security_incidents_total Intercepted prompt injections and SSRF violations',
      '# TYPE security_incidents_total counter',
      `security_incidents_total{severity="critical"} ${incidentCount.CRITICAL}`,
      `security_incidents_total{severity="high"} ${incidentCount.HIGH}`,
      `security_incidents_total{severity="medium"} ${incidentCount.MEDIUM}`,
      `security_incidents_total{severity="low"} ${incidentCount.LOW}`,
      '',
      '# HELP nodejs_memory_heap_used_bytes Process heap memory allocated',
      '# TYPE nodejs_memory_heap_used_bytes gauge',
      `nodejs_memory_heap_used_bytes ${memUsage.heapUsed}`,
      `nodejs_memory_rss_bytes ${memUsage.rss}`,
      '',
      '# HELP nodejs_uptime_seconds Process uptime in seconds',
      '# TYPE nodejs_uptime_seconds counter',
      `nodejs_uptime_seconds ${Math.round(uptime)}`,
    ];

    return lines.join('\n');
  }

  /**
   * Return JSON telemetry snapshot
   */
  static async getJsonTelemetry() {
    const db = getDatabase();
    const memUsage = process.memoryUsage();

    let taskStats = { total: 0, completed: 0, failed: 0 };
    try {
      const row = await db.get('SELECT COUNT(*) as total FROM tasks');
      taskStats.total = row ? row.total : 0;
    } catch (e) {}

    return {
      service: 'risk-agent-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      system: {
        platform: os.platform(),
        arch: os.arch(),
        cpus: os.cpus().length,
        freeMemoryMb: Math.round(os.freemem() / 1024 / 1024),
        heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
      },
      requests: {
        total: requestCounter,
        statusBreakdown: statusCounters,
      },
      tasks: taskStats,
    };
  }
}

module.exports = MetricsService;
