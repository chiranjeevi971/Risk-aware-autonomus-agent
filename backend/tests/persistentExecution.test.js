/**
 * Phase 6 Automated Test Suite
 * Tests Persistent Execution, Checkpoints, Outcome Verification Engine,
 * Irreversible Operation Uncertainty Guard, Controlled Retries, Idempotency, and Task Pause/Resume/Cancel
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const app = require('../src/app');
const { ensureMockServer, closeMockServer } = require('./testHelper');
const { initializeSocket } = require('../src/services/socketService');
const { getDatabase } = require('../src/config/db');
const browserManager = require('../src/browser/browserManager');
const { TaskOrchestrator, TASK_STATUS, SUBTASK_STATUS } = require('../src/services/taskOrchestrator');
const VerificationService = require('../src/services/verificationService');
const { runMigrations } = require('../../database/migrate');
const { runSeeds } = require('../../database/seed');

let server;
let baseUrl;
let token;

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
  token = (await loginRes.json()).token;
});

after(async () => {
  await browserManager.closeBrowser();
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeMockServer();
});

test('1. Execution Checkpoints Persistence - Saves and Retrieves Snapshots', async () => {
  const db = getDatabase();
  const taskId = 'tsk-chk-test-' + Date.now();
  await db.run(
    'INSERT INTO tasks (id, user_id, prompt, input_type, status) VALUES ($1, $2, $3, $4, $5)',
    [taskId, 'usr-demo-002', 'Checkpoint unit test', 'text', 'RUNNING']
  );

  const subId = 'sub-act-chk-' + Date.now();
  await db.run(
    `INSERT INTO subtasks (id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [subId, taskId, 'act_01', 1, 'Navigate', 'Navigate step', 'http://localhost:4000/ecommerce', 'navigate', '{}', 'COMPLETED']
  );

  const snapshot = { stepIndex: 1, completedSubtasks: ['act_01'], lastAction: 'navigate' };
  const browserData = { currentUrl: 'http://localhost:4000/ecommerce' };

  const checkpointId = await TaskOrchestrator.saveCheckpoint(
    taskId,
    subId,
    'AFTER_SUBTASK_act_01',
    snapshot,
    browserData
  );

  assert.ok(checkpointId);

  // Retrieve through TaskOrchestrator
  const latest = await TaskOrchestrator.getLatestCheckpoint(taskId);
  assert.strictEqual(latest.checkpoint_name, 'AFTER_SUBTASK_act_01');
  assert.strictEqual(latest.state_snapshot.stepIndex, 1);
  assert.strictEqual(latest.browser_data.currentUrl, 'http://localhost:4000/ecommerce');

  // Retrieve through REST API endpoint
  const res = await fetch(`${baseUrl}/api/tasks/${taskId}/checkpoints`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(data.success, true);
  assert.ok(data.checkpoints.length >= 1);
  assert.strictEqual(data.checkpoints[0].checkpoint_name, 'AFTER_SUBTASK_act_01');
});

test('2. Verification Engine - Validates Successful Outcomes & Persists Evidence', async () => {
  const db = getDatabase();
  const taskId = 'task-ver-test-' + Date.now();
  const subtaskId = 'sub-ver-' + Date.now();

  await db.run(
    'INSERT INTO tasks (id, user_id, prompt, input_type, status) VALUES ($1, $2, $3, $4, $5)',
    [taskId, 'usr-demo-002', 'Verification test', 'text', 'RUNNING']
  );
  await db.run(
    `INSERT INTO subtasks (id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [subtaskId, taskId, 'act_01', 1, 'Navigate', 'Navigate step', 'http://localhost:4000/ecommerce', 'navigate', '{}', 'RUNNING']
  );

  const { context, page } = await browserManager.createSession('usr-demo-002', taskId);
  await page.goto('http://localhost:4000/ecommerce');

  const subtask = {
    id: subtaskId,
    action_id: 'act_01',
    tool: 'navigate',
    expected_outcome: 'E-commerce product catalog loaded',
    input_params: { url: 'http://localhost:4000/ecommerce' },
  };

  const verification = await VerificationService.verifySubtask(page, subtask, taskId);
  await context.close();

  assert.strictEqual(verification.status, 'SUCCESS');
  assert.ok(verification.evidence);
  assert.ok(verification.verificationId);

  // Check database persistence
  const verifications = await VerificationService.getTaskVerifications(taskId);
  assert.ok(verifications.length >= 1);
  assert.strictEqual(verifications[0].status, 'SUCCESS');
  assert.strictEqual(verifications[0].task_id, taskId);
});

test('3. Irreversible Operation Uncertainty Guard - Prevents Blind Retries on Gateway Timeout', async () => {
  // Inject simulated uncertain transaction fault into mock ecommerce gateway
  const faultRes = await fetch('http://localhost:4000/api/faults/configure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fault: 'uncertainTransaction', enabled: true }),
  });
  assert.strictEqual(faultRes.status, 200);

  const db = getDatabase();
  const taskId = 'task-uncertain-' + Date.now();
  const subtaskId = 'sub-chkout-' + Date.now();

  await db.run(
    'INSERT INTO tasks (id, user_id, prompt, input_type, status) VALUES ($1, $2, $3, $4, $5)',
    [taskId, 'usr-demo-002', 'Uncertain transaction test', 'text', 'RUNNING']
  );
  await db.run(
    `INSERT INTO subtasks (id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [subtaskId, taskId, 'act_checkout', 1, 'Checkout', 'Checkout payment', 'http://localhost:4000/ecommerce', 'checkout', '{}', 'RUNNING']
  );

  const { context, page } = await browserManager.createSession('usr-demo-002', taskId);
  await page.goto('http://localhost:4000/ecommerce');

  // Add product to cart so checkout button appears
  await page.locator('button[aria-label="Add to Cart"]').first().click();
  await page.waitForSelector('#checkout-card', { state: 'visible' });

  // Click pay now while fault is active
  await page.locator('#pay-now-button').click();
  await page.waitForTimeout(500);

  const checkoutSubtask = {
    id: subtaskId,
    action_id: 'act_checkout',
    tool: 'checkout',
    expected_outcome: 'Order Reference ID generated',
  };

  const verification = await VerificationService.verifySubtask(page, checkoutSubtask, taskId);
  await context.close();

  // Reset fault
  await fetch('http://localhost:4000/api/faults/configure', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fault: 'uncertainTransaction', enabled: false }),
  });

  // Verify that the outcome is flagged as UNCERTAIN
  assert.strictEqual(verification.status, 'UNCERTAIN');
  assert.match(verification.evidence, /Gateway connection dropped|uncertain/i);
});

test('4. Idempotency Key - Prevents Duplicate Task Submissions & Transactions', async () => {
  const idempotencyKey = 'idem-unique-key-' + Date.now();
  const prompt = 'Find the best smartphone under ₹20,000 and compare available products.';

  // First submission
  const firstRes = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify({ prompt, inputType: 'text', autoExecute: false }),
  });

  const firstData = await firstRes.json();
  assert.strictEqual(firstRes.status, 201);
  assert.ok(firstData.taskId);

  // Duplicate second submission with same idempotency key
  const duplicateRes = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-idempotency-key': idempotencyKey,
    },
    body: JSON.stringify({ prompt, inputType: 'text', autoExecute: false }),
  });

  const duplicateData = await duplicateRes.json();
  assert.strictEqual(duplicateRes.status, 200);
  assert.strictEqual(duplicateData.isDuplicateSubmission, true);
  assert.strictEqual(duplicateData.taskId, firstData.taskId);
});

test('5. Task Control Lifecycle: Pause, Resume from Checkpoint, and Cancel', async () => {
  const db = getDatabase();
  const taskId = 'tsk-lifecycle-' + Date.now();

  // Create a running task with two subtasks
  await db.run(
    'INSERT INTO tasks (id, user_id, prompt, input_type, status) VALUES ($1, $2, $3, $4, $5)',
    [taskId, 'usr-demo-002', 'Task lifecycle verification', 'text', 'RUNNING']
  );

  const sub1 = 'sub-life-1-' + Date.now();
  const sub2 = 'sub-life-2-' + Date.now();

  await db.run(
    `INSERT INTO subtasks (id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [sub1, taskId, 'act_01', 1, 'Navigate', 'Navigate to site', 'http://localhost:4000/ecommerce', 'navigate', '{}', 'COMPLETED']
  );

  await db.run(
    `INSERT INTO subtasks (id, task_id, action_id, step_order, action_name, description, target_url, tool, input_params_json, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [sub2, taskId, 'act_02', 2, 'Search', 'Search products', 'http://localhost:4000/ecommerce', 'search', '{"query":"smartphone"}', 'PENDING']
  );

  // A. PAUSE TASK
  const pauseRes = await fetch(`${baseUrl}/api/tasks/${taskId}/pause`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const pauseData = await pauseRes.json();
  if (pauseRes.status !== 200) {
    console.error('Pause failed payload:', pauseData);
  }
  assert.strictEqual(pauseRes.status, 200);
  assert.strictEqual(pauseData.status, 'PAUSED');

  const pausedDbTask = await db.get('SELECT status FROM tasks WHERE id = $1', [taskId]);
  assert.strictEqual(pausedDbTask.status, 'PAUSED');

  // B. RESUME TASK
  const resumeRes = await fetch(`${baseUrl}/api/tasks/${taskId}/resume`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const resumeData = await resumeRes.json();
  assert.strictEqual(resumeRes.status, 200);
  assert.strictEqual(resumeData.status, 'RUNNING');

  // C. CANCEL TASK
  const cancelRes = await fetch(`${baseUrl}/api/tasks/${taskId}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const cancelData = await cancelRes.json();
  assert.strictEqual(cancelRes.status, 200);
  assert.strictEqual(cancelData.status, 'CANCELLED');

  const cancelledDbTask = await db.get('SELECT status FROM tasks WHERE id = $1', [taskId]);
  assert.strictEqual(cancelledDbTask.status, 'CANCELLED');

  const cancelledSubtask = await db.get('SELECT status FROM subtasks WHERE id = $1', [sub2]);
  assert.strictEqual(cancelledSubtask.status, 'CANCELLED');
});

test('6. Browser Crash Recovery - Detects Closed Page and Continues Execution', async () => {
  const { context, page } = await browserManager.createSession('usr-demo-002', 'crash-test-task');
  await page.goto('http://localhost:4000/ecommerce');

  // Simulate an unexpected browser page crash by manually closing it
  await page.close();
  assert.strictEqual(page.isClosed(), true);

  // Recover session
  const recovered = await browserManager.createSession('usr-demo-002', 'crash-test-task');
  assert.strictEqual(recovered.page.isClosed(), false);

  await recovered.page.goto('http://localhost:4000/ecommerce');
  const title = await recovered.page.title();
  assert.strictEqual(title, 'ShopEasy E-Commerce Portal');

  await recovered.context.close();
});
