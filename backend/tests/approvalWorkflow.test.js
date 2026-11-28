/**
 * Phase 5 Automated Test Suite
 * Tests 5-Factor Risk Assessment, Hard Rule Overrides, Cryptographic Approval Tokens,
 * TOCTOU Parameter Drift Prevention, Operator Approval/Rejection Lifecycle, and Playwright Execution
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/app');
const { ensureMockServer, closeMockServer } = require('./testHelper');
const { initializeSocket } = require('../src/services/socketService');
const { getDatabase } = require('../src/config/db');
const browserManager = require('../src/browser/browserManager');
const { runMigrations } = require('../../database/migrate');
const { runSeeds } = require('../../database/seed');

let server;
let baseUrl;
let token;

before(async () => {
  await runMigrations();
  await runSeeds();

  // Ensure port 4000 mock server is active
  await ensureMockServer();

  // Start backend server
  server = http.createServer(app);
  initializeSocket(server, { cors: { origin: '*' } });
  await new Promise((resolve) => {
    server.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  // Login as demo researcher
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  token = (await loginRes.json()).token;
});

after(async () => {
  await browserManager.closeBrowser();
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeMockServer();
});

test('1. Risk Assessment Engine - High-Risk Action Halts for Human Approval', async () => {
  const prompt = 'Add a product to the shopping cart and request permission before purchasing.';

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 201);
  assert.strictEqual(data.success, true);
  assert.strictEqual(data.status, 'AWAITING_APPROVAL');
  assert.ok(data.approval, 'Must return approval request payload');
  assert.ok(data.approval.approvalToken);
  assert.strictEqual(data.approval.riskCategory, 'HIGH');
  assert.ok(data.approval.parametersHash);

  // Check database persistence
  const db = getDatabase();
  const dbApproval = await db.get('SELECT * FROM human_approvals WHERE id = $1', [data.approval.approvalId]);
  assert.ok(dbApproval);
  assert.strictEqual(dbApproval.status, 'PENDING');
  assert.strictEqual(dbApproval.parameters_hash, data.approval.parametersHash);
});

test('2. Query Pending Approvals Endpoint Returns Active Requests', async () => {
  const res = await fetch(`${baseUrl}/api/approvals/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();

  assert.strictEqual(res.status, 200);
  assert.strictEqual(data.success, true);
  assert.ok(data.approvals.length >= 1);
});

test('3. Operator Rejection Halts Action & Cancels Dependent Subtasks', async () => {
  // Fetch pending approval
  const pendingRes = await fetch(`${baseUrl}/api/approvals/pending`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const { approvals } = await pendingRes.json();
  const targetApproval = approvals[0];

  // Submit Rejection
  const decideRes = await fetch(`${baseUrl}/api/approvals/${targetApproval.id}/decide`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      decision: 'REJECTED',
      approvalToken: targetApproval.approval_token,
      userFeedback: 'Price exceeds monthly discretionary allowance',
    }),
  });

  const decideData = await decideRes.json();
  assert.strictEqual(decideRes.status, 200);
  assert.strictEqual(decideData.decision, 'REJECTED');

  // Verify database updates
  const db = getDatabase();
  const dbApproval = await db.get('SELECT status, user_feedback FROM human_approvals WHERE id = $1', [targetApproval.id]);
  assert.strictEqual(dbApproval.status, 'REJECTED');
  assert.strictEqual(dbApproval.user_feedback, 'Price exceeds monthly discretionary allowance');

  const task = await db.get('SELECT status FROM tasks WHERE id = $1', [targetApproval.task_id]);
  assert.strictEqual(task.status, 'REJECTED');
});

test('4. TOCTOU Defense: Parameter Drift Invalidates Approval Token', async () => {
  // Create new task requiring approval
  const createRes = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt: 'Automatically fill an online application form but ask before submitting it.' }),
  });
  const { approval } = await createRes.json();

  // Attempt to approve with altered/tampered parameters
  const tamperedParams = { ...approval.inputParams, altered_data: 'MALICIOUS_OVERRIDE_PAYLOAD' };

  const decideRes = await fetch(`${baseUrl}/api/approvals/${approval.approvalId}/decide`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      decision: 'APPROVED',
      approvalToken: approval.approvalToken,
      liveParameters: tamperedParams,
    }),
  });

  const decideData = await decideRes.json();
  assert.strictEqual(decideRes.status, 400);
  assert.strictEqual(decideData.success, false);
  assert.match(decideData.error, /TOCTOU violation/i);
});

test('5. Operator Authorization: Approves & Dispatches Authorized Playwright Action', async () => {
  // Create task for technical event registration
  const createRes = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt: 'Find upcoming technical events and register me after approval.' }),
  });
  const { approval } = await createRes.json();

  // Approve with matching valid parameters
  const decideRes = await fetch(`${baseUrl}/api/approvals/${approval.approvalId}/decide`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      decision: 'APPROVED',
      approvalToken: approval.approvalToken,
      userFeedback: 'Approved delegate registration for AI Conference 2026',
      liveParameters: approval.inputParams,
    }),
  });

  const decideData = await decideRes.json();
  assert.strictEqual(decideRes.status, 200);
  assert.strictEqual(decideData.decision, 'APPROVED');
  assert.strictEqual(decideData.success, true);
  assert.ok(decideData.executionResult, 'Must execute authorized Playwright operation');
  assert.strictEqual(decideData.executionResult.success, true);

  // Verify database status
  const db = getDatabase();
  const dbApproval = await db.get('SELECT status FROM human_approvals WHERE id = $1', [approval.approvalId]);
  assert.strictEqual(dbApproval.status, 'APPROVED');
});

test('6. Replay Attack Prevention: Resolving Already Handled Approval is Rejected', async () => {
  const db = getDatabase();
  const resolvedApproval = await db.get("SELECT * FROM human_approvals WHERE status = 'APPROVED' LIMIT 1");

  const replayRes = await fetch(`${baseUrl}/api/approvals/${resolvedApproval.id}/decide`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      decision: 'APPROVED',
      approvalToken: resolvedApproval.approval_token,
    }),
  });

  const replayData = await replayRes.json();
  assert.strictEqual(replayRes.status, 400);
  assert.strictEqual(replayData.success, false);
  assert.match(replayData.error, /already been resolved/i);
});
