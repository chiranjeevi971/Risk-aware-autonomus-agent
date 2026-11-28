/**
 * Phase 3 Automated Test Suite
 * Tests Task Submission, NLU Intent/Entity Processing, DAG Plan Generation, Subtask Persistence, and Socket.IO Streaming
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { io: ClientIO } = require('socket.io-client');
const app = require('../src/app');
const { ensureMockServer, closeMockServer } = require('./testHelper');
const { initializeSocket } = require('../src/services/socketService');
const { getDatabase } = require('../src/config/db');
const browserManager = require('../src/browser/browserManager');
const { runMigrations } = require('../../database/migrate');
const { runSeeds } = require('../../database/seed');

let server;
let port;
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
      port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  // Log in as demo researcher
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const data = await loginRes.json();
  token = data.token;
});

after(async () => {
  await browserManager.closeBrowser();
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closeMockServer();
});

test('1. Task Submission & Planning - E-Commerce Smartphone Comparison', async () => {
  const prompt = 'Find the best smartphone under ₹20,000 and compare available products.';

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, inputType: 'text', autoExecute: false }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 201);
  assert.strictEqual(data.success, true);
  assert.ok(data.taskId);
  assert.ok(['RISK_ASSESSMENT', 'RUNNING'].includes(data.status));
  assert.strictEqual(data.nlu.category, 'ECOMMERCE');
  assert.strictEqual(data.nlu.budget, 20000);
  assert.strictEqual(data.plan.plan_validation_status, 'VALID');
  assert.ok(data.plan.subtasks.length >= 3);

  // Check subtasks persisted in database
  const db = getDatabase();
  const subtasks = await db.all(
    'SELECT action_id, step_order, tool, target_url, expected_outcome FROM subtasks WHERE task_id = $1 ORDER BY step_order ASC',
    [data.taskId]
  );
  assert.strictEqual(subtasks.length, data.plan.subtasks.length);
  assert.strictEqual(subtasks[0].action_id, 'act_01');
  assert.strictEqual(subtasks[0].tool, 'navigate');
  assert.strictEqual(subtasks[1].action_id, 'act_02');
  assert.strictEqual(subtasks[1].tool, 'search');
});

test('2. Ambiguous Task - Missing Crucial Information Pauses for Clarification', async () => {
  const prompt = 'Book a flight';

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, inputType: 'text', autoExecute: false }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(data.requiresClarification, true);
  assert.ok(data.clarificationQuestion);
  assert.strictEqual(data.status, 'AWAITING_APPROVAL');

  // Verify task status in database
  const db = getDatabase();
  const task = await db.get('SELECT status, error_message FROM tasks WHERE id = $1', [data.taskId]);
  assert.strictEqual(task.status, 'AWAITING_APPROVAL');
  assert.ok(task.error_message.includes('missing details'));
});

test('3. Voice Input Instruction - Preserves input_type=voice', async () => {
  const prompt = 'Find a hotel under ₹3,000 per night.';

  const res = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt, inputType: 'voice', autoExecute: false }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 201);
  assert.strictEqual(data.nlu.category, 'HOSPITALITY');

  const db = getDatabase();
  const task = await db.get('SELECT input_type FROM tasks WHERE id = $1', [data.taskId]);
  assert.strictEqual(task.input_type, 'voice');
});

test('4. Real-Time Socket.IO Streaming - Broadcasts Plan Generation', async () => {
  const prompt = 'Find upcoming technical events and register me after approval.';

  await new Promise((resolve, reject) => {
    const socket = ClientIO(baseUrl, {
      transports: ['websocket'],
      auth: { token },
    });

    let planReceived = false;

    let pendingReq = null;
    socket.on('connect', () => {
      // Trigger task submission after socket connects
      pendingReq = fetch(`${baseUrl}/api/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ prompt, autoExecute: false }),
      }).catch(reject);
    });

    socket.on('plan:generated', async (payload) => {
      assert.ok(payload.taskId);
      assert.ok(payload.subtasks.length >= 2);
      planReceived = true;
      socket.close();
      if (pendingReq) await pendingReq.catch(() => {});
      setTimeout(resolve, 50);
    });

    socket.on('connect_error', reject);
  });
});
