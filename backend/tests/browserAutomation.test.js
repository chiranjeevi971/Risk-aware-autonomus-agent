/**
 * Phase 4 Automated Test Suite
 * Tests Mock Applications, Policy-Guarded Playwright Browser Automation, Screenshot Capture, and Outcome Verification
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { ensureMockServer, closeMockServer } = require('./testHelper');
const browserManager = require('../src/browser/browserManager');
const executionEngine = require('../src/browser/executionEngine');

const MOCK_PORT = 4000;

before(async () => {
  await ensureMockServer();
});

after(async () => {
  await browserManager.closeBrowser();
  await closeMockServer();
  console.log('[TEST CLEANUP] Browser closed cleanly');
});

test('1. Mock Sites Health & Endpoints Active', async () => {
  const res = await fetch(`http://localhost:${MOCK_PORT}/health`);
  const data = await res.json();
  assert.strictEqual(res.status, 200);
  assert.strictEqual(data.status, 'healthy');
  assert.strictEqual(data.apps.length, 5);
});

test('2. Playwright E-Commerce Workflow: Navigate, Search under 20k, Compare', async () => {
  const taskId = 'tsk_test_ecom_' + Date.now();
  const { context, page } = await browserManager.createSession('usr_test', taskId);

  try {
    // Step 1: Navigate to ShopEasy
    const navSubtask = {
      action_id: 'act_01',
      step_order: 1,
      action_name: 'Navigate to E-Commerce',
      required_tool: 'navigate',
      target_url: `http://localhost:${MOCK_PORT}/ecommerce`,
      input_params: { url: `http://localhost:${MOCK_PORT}/ecommerce` },
      expected_outcome: 'ShopEasy homepage loaded',
    };
    const navResult = await executionEngine.executeSubtask(page, navSubtask, taskId);
    assert.strictEqual(navResult.success, true);
    assert.strictEqual(navResult.verification.status, 'SUCCESS');
    assert.ok(navResult.screenshot, 'Must capture screenshot');

    // Step 2: Search smartphone under 20k
    const searchSubtask = {
      action_id: 'act_02',
      step_order: 2,
      action_name: 'Search Smartphones',
      required_tool: 'search',
      target_url: `http://localhost:${MOCK_PORT}/ecommerce`,
      input_params: { query: 'smartphone', max_price: 20000 },
      expected_outcome: 'Product list filtered under 20k',
    };
    const searchResult = await executionEngine.executeSubtask(page, searchSubtask, taskId);
    assert.strictEqual(searchResult.success, true);
    assert.strictEqual(searchResult.verification.status, 'SUCCESS');

    // Step 3: Compare Top 3 Products
    const compareSubtask = {
      action_id: 'act_03',
      step_order: 3,
      action_name: 'Compare Products',
      required_tool: 'compare',
      target_url: `http://localhost:${MOCK_PORT}/ecommerce`,
      input_params: { item_count: 3 },
      expected_outcome: 'Comparison matrix compiled',
    };
    const compareResult = await executionEngine.executeSubtask(page, compareSubtask, taskId);
    assert.strictEqual(compareResult.success, true);
    assert.strictEqual(compareResult.verification.status, 'SUCCESS');

    // Verify DOM contains comparison table
    const isComparisonVisible = await page.isVisible('#comparison-card');
    assert.strictEqual(isComparisonVisible, true);
  } finally {
    await context.close();
  }
});

test('3. Playwright Flight Workflow: Navigate & Search VTZ to HYD', async () => {
  const taskId = 'tsk_test_flight_' + Date.now();
  const { context, page } = await browserManager.createSession('usr_test', taskId);

  try {
    // Step 1: Navigate to Flight search
    const navSubtask = {
      action_id: 'act_01',
      required_tool: 'navigate',
      target_url: `http://localhost:${MOCK_PORT}/flight`,
      input_params: { url: `http://localhost:${MOCK_PORT}/flight` },
      expected_outcome: 'Flight search loaded',
    };
    await executionEngine.executeSubtask(page, navSubtask, taskId);

    // Step 2: Search flight from Visakhapatnam to Hyderabad
    const searchSubtask = {
      action_id: 'act_02',
      required_tool: 'search',
      target_url: `http://localhost:${MOCK_PORT}/flight`,
      input_params: { origin: 'Visakhapatnam', destination: 'Hyderabad' },
      expected_outcome: 'Flights listed',
    };
    const searchResult = await executionEngine.executeSubtask(page, searchSubtask, taskId);
    assert.strictEqual(searchResult.success, true);

    // Step 3: Extract cheapest flight
    const extractSubtask = {
      action_id: 'act_03',
      required_tool: 'extract_data',
      target_url: `http://localhost:${MOCK_PORT}/flight`,
      input_params: { criteria: 'lowest_price' },
      expected_outcome: 'Lowest fare identified',
    };
    const extractResult = await executionEngine.executeSubtask(page, extractSubtask, taskId);
    assert.strictEqual(extractResult.success, true);
    assert.strictEqual(extractResult.verification.status, 'SUCCESS');
  } finally {
    await context.close();
  }
});

test('4. Playwright Form Filling without Submission: Preserves Uncommitted State', async () => {
  const taskId = 'tsk_test_portal_' + Date.now();
  const { context, page } = await browserManager.createSession('usr_test', taskId);

  try {
    const fillSubtask = {
      action_id: 'act_01',
      required_tool: 'fill_form',
      target_url: `http://localhost:${MOCK_PORT}/portal`,
      input_params: {
        full_name: 'Dr. Alan Turing',
        email: 'turing@ai.edu',
        purpose: 'Major Project Evaluation Demonstration',
      },
      expected_outcome: 'Form inputs populated',
    };
    const fillResult = await executionEngine.executeSubtask(page, fillSubtask, taskId);
    assert.strictEqual(fillResult.success, true);

    // Verify fields in live DOM
    const nameVal = await page.inputValue('#applicant-name');
    const emailVal = await page.inputValue('#applicant-email');
    assert.strictEqual(nameVal, 'Dr. Alan Turing');
    assert.strictEqual(emailVal, 'turing@ai.edu');

    // Confirm that submission result is NOT displayed yet (uncommitted)
    const resultText = await page.innerText('#submission-result');
    assert.strictEqual(resultText, '');
  } finally {
    await context.close();
  }
});

test('5. Security Guardrail: Non-Allowlisted Domain Navigation is Blocked', async () => {
  const taskId = 'tsk_test_sec_' + Date.now();
  const { context, page } = await browserManager.createSession('usr_test', taskId);

  try {
    const maliciousSubtask = {
      action_id: 'act_malicious',
      required_tool: 'navigate',
      target_url: 'http://malicious-external-domain.xyz/phishing',
      input_params: {},
      expected_outcome: 'Blocked',
    };

    const res = await executionEngine.executeSubtask(page, maliciousSubtask, taskId);
    assert.strictEqual(res.success, false);
    assert.match(res.error, /Security Violation: Target URL/i);
  } finally {
    await context.close();
  }
});
