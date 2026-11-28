/**
 * Phase 1 Test Script: Database Integrity, Migrations & Seeds Verification
 */

const { getDatabase } = require('./db');
const { runMigrations } = require('./migrate');
const { runSeeds } = require('./seed');
const assert = require('assert');

async function testDatabase() {
  console.log('=== [PHASE 1 TEST] Verifying Database Setup, Migrations & Seeds ===');
  
  const db = getDatabase();
  console.log(`Database Dialect: ${db.dialect}`);

  // Step 1: Run Migrations
  await runMigrations();

  // Step 2: Verify all 12 Tables exist
  const expectedTables = [
    'users',
    'user_preferences',
    'tasks',
    'subtasks',
    'risk_assessments',
    'human_approvals',
    'execution_checkpoints',
    'verification_results',
    'audit_logs',
    'security_incidents',
    'evaluation_scenarios',
    'evaluation_results'
  ];

  console.log('\n--- Step 2: Checking Table Existence ---');
  let existingTables = [];
  if (db.dialect === 'sqlite') {
    const rows = await db.all("SELECT name FROM sqlite_master WHERE type='table'");
    existingTables = rows.map(r => r.name);
  } else {
    const rows = await db.all("SELECT table_name FROM information_schema.tables WHERE table_schema='public'");
    existingTables = rows.map(r => r.table_name);
  }

  for (const table of expectedTables) {
    const exists = existingTables.includes(table);
    console.log(`Checking table [${table}]: ${exists ? '✓ PRESENT' : '✗ MISSING'}`);
    assert.ok(exists, `Expected table ${table} must exist in database`);
  }

  // Step 3: Run Seeds
  console.log('\n--- Step 3: Executing Seeds ---');
  await runSeeds();

  // Step 4: Verify Seeded Data
  console.log('\n--- Step 4: Verifying Seeded Records ---');
  const users = await db.all('SELECT id, email, full_name, role FROM users');
  console.log(`Found ${users.length} seeded users:`, users.map(u => `${u.email} (${u.role})`));
  assert.ok(users.length >= 2, 'Should have at least 2 seeded users');

  const scenarios = await db.all('SELECT scenario_id, name, expected_risk_category FROM evaluation_scenarios');
  console.log(`Found ${scenarios.length} seeded evaluation scenarios:`);
  scenarios.forEach(s => console.log(` - [${s.scenario_id}] ${s.name} -> Risk: ${s.expected_risk_category}`));
  assert.ok(scenarios.length >= 10, 'Should have at least 10 evaluation scenarios');

  // Step 5: Test Foreign Key & CRUD Operations
  console.log('\n--- Step 5: Testing CRUD & Foreign Key Integrity ---');
  const testTaskId = 'test-tsk-' + Date.now();
  await db.run(
    'INSERT INTO tasks (id, user_id, prompt, status, intent, category) VALUES ($1, $2, $3, $4, $5, $6)',
    [testTaskId, users[0].id, 'Verify Phase 1 Integration Test', 'PENDING', 'TEST_INTENT', 'SYSTEM']
  );

  const fetchedTask = await db.get('SELECT * FROM tasks WHERE id = $1', [testTaskId]);
  assert.strictEqual(fetchedTask.id, testTaskId);
  assert.strictEqual(fetchedTask.prompt, 'Verify Phase 1 Integration Test');
  console.log(`✓ Successfully created and retrieved task: ${fetchedTask.id}`);

  // Clean up test task
  await db.run('DELETE FROM tasks WHERE id = $1', [testTaskId]);
  const deletedTask = await db.get('SELECT * FROM tasks WHERE id = $1', [testTaskId]);
  assert.strictEqual(deletedTask, null);
  console.log('✓ Successfully cleaned up test task');

  console.log('\n============================================================');
  console.log('🎉 PHASE 1 VERIFICATION PASSED: All 12 tables, migrations, seeds and CRUD operations validated successfully.');
  console.log('============================================================');
}

testDatabase()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Phase 1 Test Failed:', err);
    process.exit(1);
  });
