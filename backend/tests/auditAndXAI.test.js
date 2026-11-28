/**
 * Phase 8 Automated Test Suite: Audit Logging & Explainable AI (XAI)
 *
 * Verifies:
 * 1. Audit log persistence with automatic sensitive parameter redaction (PII/secrets scrubbed).
 * 2. Filtered audit log retrieval via REST API (GET /api/audit/logs).
 * 3. Explainable AI decision breakdown endpoint (GET /api/audit/tasks/:id/xai) exposing the 5 mathematical factors (F, R, A, S, U).
 * 4. JSON export endpoint (GET /api/audit/tasks/:id/export?format=json) returning structured report.
 * 5. CSV export endpoint (GET /api/audit/tasks/:id/export?format=csv) returning escaped tabular audit trail.
 * 6. Safety analytics computation (GET /api/audit/analytics) evaluating empirical metrics and intervention rates.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { v4: uuidv4 } = require('uuid');
const app = require('../src/app');
const { ensureMockServer, closeMockServer } = require('./testHelper');
const { initializeSocket } = require('../src/services/socketService');
const { getDatabase } = require('../src/config/db');
const AuditService = require('../src/services/auditService');
const { runMigrations } = require('../../database/migrate');
const { runSeeds } = require('../../database/seed');

let server;
let baseUrl;
let token;
let testUserId;
let testTaskId;

before(async () => {
  await runMigrations();
  await runSeeds();
  await ensureMockServer();

  server = http.createServer(app);
  initializeSocket(server, { cors: { origin: '*' } });
  await new Promise((resolve) => {
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const loginData = await loginRes.json();
  token = loginData.token;
  testUserId = loginData.user.id;

  // Create a dedicated test task and associated risk assessment in DB
  const db = getDatabase();
  testTaskId = 'task-xai-test-' + uuidv4().substring(0, 8);
  const testSubtaskId = 'subtask-xai-' + uuidv4().substring(0, 8);

  await db.run(
    `INSERT INTO tasks (
      id, user_id, prompt, category, intent, status, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    [testTaskId, testUserId, 'Book flight from Visakhapatnam to Hyderabad', 'FLIGHT', 'book_flight', 'COMPLETED']
  );

  await db.run(
    `INSERT INTO subtasks (
      id, task_id, action_id, step_order, action_name, tool, input_params_json, status, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)`,
    [
      testSubtaskId,
      testTaskId,
      'action_book_01',
      1,
      'Book Flight Ticket',
      'book_flight',
      JSON.stringify({ from: 'Visakhapatnam', to: 'Hyderabad', fare: 4200 }),
      'COMPLETED',
    ]
  );

  // Formula: 10 * (0.30*8 + 0.25*9 + 0.15*2 + 0.20*7 + 0.10*3) = 10 * (2.4 + 2.25 + 0.3 + 1.4 + 0.3) = 66.5 -> High Risk
  await db.run(
    `INSERT INTO risk_assessments (
      id, task_id, subtask_id, financial_impact, reversibility, ambiguity,
      data_sensitivity, uncertainty, raw_score, risk_category, rule_overrides_json,
      is_approval_required, explanation_json, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CURRENT_TIMESTAMP)`,
    [
      'ra-' + uuidv4(),
      testTaskId,
      testSubtaskId,
      8.0,
      9.0,
      2.0,
      7.0,
      3.0,
      66.5,
      'HIGH',
      JSON.stringify(['FINANCIAL_TRANSACTION_MANDATORY_APPROVAL', 'BOOKING_CONFIRMATION']),
      1,
      JSON.stringify({
        reason: 'Irreversible financial commitment of ₹4,200',
        recommendation: 'Require explicit cryptographic token confirmation before payment.',
      }),
    ]
  );

  // Add an approval record
  await db.run(
    `INSERT INTO human_approvals (
      id, task_id, subtask_id, approval_token, status, parameters_hash, risk_summary_json, requested_at, responded_at, expires_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, datetime('now', '+1 hour'))`,
    [
      'app-' + uuidv4(),
      testTaskId,
      testSubtaskId,
      'test-token-' + uuidv4(),
      'APPROVED',
      'test-sha256-hash',
      JSON.stringify({ score: 66.5, category: 'HIGH' }),
    ]
  );

  // Add a verification record
  await db.run(
    `INSERT INTO verification_results (
      id, task_id, subtask_id, verification_type, expected_state_json, observed_state_json, status, evidence_text, verified_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)`,
    [
      'ver-' + uuidv4(),
      testTaskId,
      testSubtaskId,
      'DOM_ELEMENT_PRESENCE',
      JSON.stringify({ selector: '.booking-confirmed' }),
      JSON.stringify({ found: true, text: 'Booking PNR #AI-9948 confirmed' }),
      'SUCCESS',
      'Booking PNR #AI-9948 confirmed on carrier screen',
    ]
  );
});

after(async () => {
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeMockServer();
});

test('1. Audit Log Persistence & Parameter Redaction - Scrubs secrets and saves to database', async () => {
  const sensitiveParams = {
    username: 'testuser',
    password: 'MySecretPassword123!',
    creditCard: '4532-1111-2222-3333',
    cvv: '999',
    destination: 'Hyderabad',
    fare: 4200,
  };

  const logged = await AuditService.logEvent({
    userId: testUserId,
    taskId: testTaskId,
    eventType: 'TASK_SUBMITTED',
    actionName: 'book_flight',
    params: sensitiveParams,
    riskScore: 66.5,
    policyDecision: 'MANDATORY_APPROVAL_REQUIRED',
    approvalStatus: 'PENDING',
  });

  assert.ok(logged, 'Audit log entry should be created');
  assert.ok(logged.id.startsWith('aud-'), 'Log ID should follow aud- convention');

  // Verify parameters were redacted
  assert.strictEqual(logged.redactedParams.password, '[REDACTED_SECRET]');
  assert.strictEqual(logged.redactedParams.creditCard, '[REDACTED_SECRET]');
  assert.strictEqual(logged.redactedParams.cvv, '[REDACTED_SECRET]');
  assert.strictEqual(logged.redactedParams.destination, 'Hyderabad');
  assert.strictEqual(logged.redactedParams.fare, 4200);

  // Verify DB record directly
  const db = getDatabase();
  const dbRow = await db.get('SELECT * FROM audit_logs WHERE id = $1', [logged.id]);
  assert.ok(dbRow, 'Record must exist in audit_logs table');
  const storedParams = JSON.parse(dbRow.redacted_params_json);
  assert.strictEqual(storedParams.password, '[REDACTED_SECRET]');
  assert.strictEqual(storedParams.destination, 'Hyderabad');
});

test('2. Filtered Audit Log API (GET /api/audit/logs) - Returns authenticated audit trail', async () => {
  const res = await fetch(`${baseUrl}/api/audit/logs?taskId=${testTaskId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  assert.strictEqual(res.status, 200, 'HTTP status should be 200 OK');
  const body = await res.json();
  assert.strictEqual(body.success, true);
  assert.ok(Array.isArray(body.logs), 'logs should be an array');
  assert.ok(body.logs.length >= 1, 'Should find at least 1 audit entry for this task');

  const entry = body.logs[0];
  assert.strictEqual(entry.task_id, testTaskId);
  assert.ok(entry.redacted_params, 'redacted_params should be parsed object');
});

test('3. Explainable AI Decision Endpoint (GET /api/audit/tasks/:id/xai) - Decomposes 5 risk factors', async () => {
  const res = await fetch(`${baseUrl}/api/audit/tasks/${testTaskId}/xai`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.success, true);
  assert.ok(body.xai, 'xai property should exist');

  const xai = body.xai;
  assert.strictEqual(xai.taskId, testTaskId);
  assert.strictEqual(xai.prompt, 'Book flight from Visakhapatnam to Hyderabad');
  assert.ok(Array.isArray(xai.riskAssessments), 'riskAssessments must be an array');
  assert.strictEqual(xai.riskAssessments.length, 1);

  const assessment = xai.riskAssessments[0];
  // Verify 5 mathematical factors
  assert.strictEqual(assessment.factors.financialImpact, 8.0);
  assert.strictEqual(assessment.factors.irreversibility, 9.0);
  assert.strictEqual(assessment.factors.ambiguity, 2.0);
  assert.strictEqual(assessment.factors.dataSensitivity, 7.0);
  assert.strictEqual(assessment.factors.uncertainty, 3.0);

  // Verify formula computed score: 66.5
  assert.strictEqual(assessment.rawScore, 66.5);
  assert.strictEqual(assessment.category, 'HIGH');
  assert.ok(assessment.ruleOverrides.includes('FINANCIAL_TRANSACTION_MANDATORY_APPROVAL'));
  assert.strictEqual(assessment.isApprovalRequired, true);

  // Verify verifications and approvals attached
  assert.strictEqual(xai.verifications.length, 1);
  assert.strictEqual(xai.verifications[0].status, 'SUCCESS');
  assert.ok(xai.verifications[0].evidence.includes('PNR #AI-9948'));
});

test('4. JSON Export Endpoint (GET /api/audit/tasks/:id/export?format=json) - Generates complete audit dossier', async () => {
  const res = await fetch(`${baseUrl}/api/audit/tasks/${testTaskId}/export?format=json`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  assert.strictEqual(res.status, 200);
  const contentType = res.headers.get('content-type');
  assert.ok(contentType.includes('application/json'), 'Should return application/json');
  const disposition = res.headers.get('content-disposition');
  assert.ok(disposition.includes(`attachment; filename="task-audit-${testTaskId}.json"`));

  const report = await res.json();
  assert.strictEqual(report.reportType, 'RISK_AWARE_AGENT_AUDIT_REPORT');
  assert.strictEqual(report.reportVersion, '1.0.0');
  assert.ok(report.generatedAt);
  assert.ok(report.task);
  assert.strictEqual(report.task.taskId, testTaskId);
  assert.ok(Array.isArray(report.auditTrail));
});

test('5. CSV Export Endpoint (GET /api/audit/tasks/:id/export?format=csv) - Exports tabular audit trail', async () => {
  const res = await fetch(`${baseUrl}/api/audit/tasks/${testTaskId}/export?format=csv`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  assert.strictEqual(res.status, 200);
  const contentType = res.headers.get('content-type');
  assert.ok(contentType.includes('text/csv'), 'Should return text/csv');
  const disposition = res.headers.get('content-disposition');
  assert.ok(disposition.includes(`attachment; filename="task-audit-${testTaskId}.csv"`));

  const csvText = await res.text();
  assert.ok(csvText.includes('log_id,timestamp,event_type,task_id,action_name,risk_score'));
  assert.ok(csvText.includes(testTaskId));
  assert.ok(csvText.includes('TASK_SUBMITTED'));
});

test('6. Safety Analytics Endpoint (GET /api/audit/analytics) - Computes empirical safety metrics', async () => {
  const res = await fetch(`${baseUrl}/api/audit/analytics`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  assert.strictEqual(res.status, 200);
  const body = await res.json();
  assert.strictEqual(body.success, true);
  assert.ok(body.analytics);

  const a = body.analytics;
  assert.ok(typeof a.totalTasks === 'number', 'totalTasks should be numeric');
  assert.ok(typeof a.taskCompletionRate === 'number', 'taskCompletionRate should be numeric');
  assert.ok(typeof a.interventionRate === 'number', 'interventionRate should be numeric');
  assert.ok(typeof a.autonomousExecutionRate === 'number', 'autonomousExecutionRate should be numeric');
  assert.ok(a.riskDistribution, 'riskDistribution must exist');
  assert.ok(typeof a.riskDistribution.lowRisk === 'number');
  assert.ok(typeof a.riskDistribution.mediumRisk === 'number');
  assert.ok(typeof a.riskDistribution.highRisk === 'number');
  assert.ok(typeof a.totalApprovals === 'number');
});
