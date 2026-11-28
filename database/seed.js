/**
 * Database Seed Runner
 * Applies initial seed data for development, testing, and benchmark scenarios.
 */

const fs = require('fs');
const path = require('path');
const { getDatabase } = require('./db');

async function runSeeds() {
  const db = getDatabase();
  console.log(`[SEED] Seeding database for dialect: ${db.dialect}`);

  const seedsDir = path.join(__dirname, 'seeds');
  if (!fs.existsSync(seedsDir)) {
    console.log('[SEED] No seeds directory found.');
    return;
  }

  const files = fs.readdirSync(seedsDir).filter(f => f.endsWith('.sql')).sort();

  for (const file of files) {
    console.log(`[SEED] Executing seed file: ${file}...`);
    let sqlContent = fs.readFileSync(path.join(seedsDir, file), 'utf8');

    // If SQLite, handle PostgreSQL-specific ON CONFLICT syntax if necessary
    // SQLite 3.24+ supports ON CONFLICT (email) DO NOTHING
    await db.exec(sqlContent);
    console.log(`[SEED] Executed: ${file}`);
  }

  console.log('[SEED] All seeds loaded successfully.');
}

if (require.main === module) {
  runSeeds()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[SEED ERROR]:', err);
      process.exit(1);
    });
}

module.exports = { runSeeds };
