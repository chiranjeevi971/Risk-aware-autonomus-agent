/**
 * Phase 2 Automated Test Suite
 * Tests User Authentication, Protected Routes, User Isolation, and Authenticated Socket.IO
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { io: ClientIO } = require('socket.io-client');
const app = require('../src/app');
const { initializeSocket } = require('../src/services/socketService');
const { getDatabase } = require('../src/config/db');
const { runMigrations } = require('../../database/migrate');
const { runSeeds } = require('../../database/seed');

let server;
let port;
let baseUrl;

before(async () => {
  // Ensure DB migrations & seeds are applied
  await runMigrations();
  await runSeeds();

  // Start HTTP server on dynamic port
  server = http.createServer(app);
  initializeSocket(server, { cors: { origin: '*' } });

  await new Promise((resolve) => {
    server.listen(0, () => {
      port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      console.log(`[TEST SERVER] Running on ${baseUrl}`);
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('1. User Registration - Success with Valid Data', async () => {
  const uniqueEmail = `test_${Date.now()}@domain.com`;
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: uniqueEmail,
      password: 'SecurePassword123',
      fullName: 'Dr. Alan Turing',
    }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 201);
  assert.strictEqual(data.success, true);
  assert.ok(data.token, 'Should return JWT token');
  assert.strictEqual(data.user.email, uniqueEmail);
  assert.strictEqual(data.user.fullName, 'Dr. Alan Turing');
  assert.ok(data.preferences, 'Should return default preferences');
  assert.strictEqual(data.preferences.riskThresholdLow, 30);
  assert.strictEqual(data.preferences.riskThresholdHigh, 60);
});

test('2. User Registration - Rejects Duplicate Email', async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@demo.edu', // Seeded in Phase 1
      password: 'SecurePassword123',
      fullName: 'Duplicate Student',
    }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 409);
  assert.strictEqual(data.success, false);
  assert.match(data.error, /already exists/i);
});

test('3. User Registration - Rejects Weak Password', async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'weakpass@test.com',
      password: 'short',
      fullName: 'Weak Password Tester',
    }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 400);
  assert.strictEqual(data.success, false);
  assert.match(data.error, /8 characters/i);
});

test('4. User Login - Success with Correct Credentials', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@demo.edu',
      password: 'Password@123',
    }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(data.success, true);
  assert.ok(data.token, 'Should return JWT token');
  assert.strictEqual(data.user.email, 'student@demo.edu');
});

test('5. User Login - Fails with Incorrect Password', async () => {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'student@demo.edu',
      password: 'WrongPassword999',
    }),
  });

  const data = await res.json();
  assert.strictEqual(res.status, 401);
  assert.strictEqual(data.success, false);
  assert.match(data.error, /invalid email or password/i);
});

test('6. Protected Route /api/auth/me - Requires Bearer Token', async () => {
  // Missing token
  const resNoToken = await fetch(`${baseUrl}/api/auth/me`);
  assert.strictEqual(resNoToken.status, 401);

  // Invalid token
  const resBadToken = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer this-is-a-fake-token' },
  });
  assert.strictEqual(resBadToken.status, 401);

  // Valid token from login
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const { token } = await loginRes.json();

  const resValid = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const meData = await resValid.json();

  assert.strictEqual(resValid.status, 200);
  assert.strictEqual(meData.success, true);
  assert.strictEqual(meData.user.email, 'student@demo.edu');
  assert.ok(meData.preferences, 'Must include user safety preferences');
});

test('7. Update User Safety Preferences - Valid & Invalid Thresholds', async () => {
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const { token } = await loginRes.json();

  // Test Invalid: Low threshold >= High threshold
  const resInvalid = await fetch(`${baseUrl}/api/auth/preferences`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      riskThresholdLow: 70,
      riskThresholdHigh: 40,
    }),
  });
  assert.strictEqual(resInvalid.status, 400);

  // Test Valid Update
  const resValid = await fetch(`${baseUrl}/api/auth/preferences`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      riskThresholdLow: 25,
      riskThresholdHigh: 65,
      weights: {
        financial: 0.35,
        reversibility: 0.25,
        ambiguity: 0.15,
        data_sensitivity: 0.15,
        uncertainty: 0.10,
      },
    }),
  });

  const validData = await resValid.json();
  assert.strictEqual(resValid.status, 200);
  assert.strictEqual(validData.preferences.riskThresholdLow, 25);
  assert.strictEqual(validData.preferences.riskThresholdHigh, 65);
  assert.strictEqual(validData.preferences.weights.financial, 0.35);
});

test('8. User Isolation - Users Cannot Access Tasks of Other Users', async () => {
  // Login as student
  const studentLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const studentToken = (await studentLogin.json()).token;

  // Login as admin
  const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@riskagent.ai', password: 'Password@123' }),
  });
  const adminToken = (await adminLogin.json()).token;

  // Student fetches tasks - should see student's seeded tasks
  const studentTasksRes = await fetch(`${baseUrl}/api/tasks`, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const studentTasks = await studentTasksRes.json();
  assert.strictEqual(studentTasksRes.status, 200);
  assert.ok(studentTasks.tasks.length >= 1);

  // Student tries to fetch a task belonging to student -> succeeds
  const taskId = studentTasks.tasks[0].id;
  const singleTaskRes = await fetch(`${baseUrl}/api/tasks/${taskId}`, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert.strictEqual(singleTaskRes.status, 200);

  // Admin tries to fetch student's specific task -> rejected with 404 (isolation)
  const unauthorizedRes = await fetch(`${baseUrl}/api/tasks/${taskId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.strictEqual(unauthorizedRes.status, 404);
});

test('9. WebSocket Gateway - Handshake Authentication & Real-Time Ping-Pong', async () => {
  // 9a. Rejects unauthenticated socket
  await new Promise((resolve) => {
    const unauthSocket = ClientIO(baseUrl, {
      transports: ['websocket'],
      autoConnect: true,
    });

    unauthSocket.on('connect_error', (err) => {
      assert.match(err.message, /authentication error/i);
      unauthSocket.disconnect();
      resolve();
    });
  });

  // 9b. Connects with valid JWT
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student@demo.edu', password: 'Password@123' }),
  });
  const { token } = await loginRes.json();

  await new Promise((resolve, reject) => {
    const authSocket = ClientIO(baseUrl, {
      transports: ['websocket'],
      auth: { token },
    });

    authSocket.on('connect', () => {
      // Send ping
      authSocket.emit('client:ping', { testMessage: 'hello-socket' });
    });

    authSocket.on('server:pong', (payload) => {
      assert.strictEqual(payload.clientData.testMessage, 'hello-socket');
      assert.ok(payload.userId, 'Must return authenticated userId');
      authSocket.disconnect();
      resolve();
    });

    authSocket.on('connect_error', (err) => {
      reject(err);
    });
  });
});
