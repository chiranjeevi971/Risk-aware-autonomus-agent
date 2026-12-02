/**
 * Database Migration Runner
 * Applies SQL migrations sequentially and tracks applied versions.
 */

const fs = require('fs');
const path = require('path');
const { getDatabase } = require('./db');

async function columnExists(db, tableName, columnName) {
  if (db.dialect === 'sqlite') {
    const cols = await db.all(`PRAGMA table_info(${tableName})`);
    return cols.some((c) => c.name.toLowerCase() === columnName.toLowerCase());
  }
  const row = await db.get(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [tableName.toLowerCase(), columnName.toLowerCase()]
  );
  return Boolean(row);
}

async function executeMigrationSql(db, sqlContent) {
  const statements = sqlContent.split(';');
  for (const rawStmt of statements) {
    const stmt = rawStmt
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n')
      .trim();

    if (!stmt) continue;

    const alterMatch = stmt.match(
      /^ALTER\s+TABLE\s+([a-zA-Z0-9_]+)\s+ADD\s+COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)/i
    );
    if (alterMatch) {
      const [, tableName, columnName] = alterMatch;
      if (await columnExists(db, tableName, columnName)) {
        console.log(`[MIGRATE] Skipping existing column ${tableName}.${columnName}`);
        continue;
      }
    }

    await db.exec(`${stmt};`);
  }
}

async function runMigrations() {
  const db = getDatabase();
  console.log(`[MIGRATE] Running migrations for dialect: ${db.dialect}`);

  // Create migrations table if not exists
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    console.log('[MIGRATE] No migrations directory found.');
    return;
  }

  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  for (const file of files) {
    const migrationId = file;
    const existing = await db.get('SELECT id FROM schema_migrations WHERE id = $1', [migrationId]);

    if (!existing) {
      console.log(`[MIGRATE] Applying migration: ${file}...`);
      const sqlContent = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      // Execute SQL statements idempotently
      await executeMigrationSql(db, sqlContent);

      // Record migration
      await db.run('INSERT INTO schema_migrations (id) VALUES ($1)', [migrationId]);
      console.log(`[MIGRATE] Applied: ${file}`);
    } else {
      console.log(`[MIGRATE] Skipping already applied migration: ${file}`);
    }
  }

  console.log('[MIGRATE] All migrations applied successfully.');
}

if (require.main === module) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[MIGRATE ERROR]:', err);
      process.exit(1);
    });
}

module.exports = { runMigrations };
