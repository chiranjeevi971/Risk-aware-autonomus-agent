/**
 * Database Adapter with Dual-Support (PostgreSQL & SQLite)
 * Provides consistent Promise-based query interface across database engines.
 */

const path = require('path');
const fs = require('fs');
require('dotenv').config();

let adapter = null;

class SQLiteAdapter {
  constructor(dbPath) {
    const sqlite3 = require('sqlite3').verbose();
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    this.dbPath = dbPath;
    this.dialect = 'sqlite';
    this.db = new sqlite3.Database(dbPath);
    this.db.configure('busyTimeout', 15000);
    // Enable WAL mode and foreign keys
    this.db.run('PRAGMA foreign_keys = ON;');
    this.db.run('PRAGMA journal_mode = WAL;');
  }

  // Translate PostgreSQL $1, $2 placeholders to SQLite ?, ?
  // Also translate ON CONFLICT / syntax peculiarities if needed
  normalizeQuery(sql) {
    return sql.replace(/\$(\d+)/g, '?');
  }

  query(sql, params = []) {
    return new Promise((resolve, reject) => {
      const normalized = this.normalizeQuery(sql);
      const trimmed = sql.trim().toUpperCase();

      if (trimmed.startsWith('SELECT') || trimmed.startsWith('PRAGMA')) {
        this.db.all(normalized, params, (err, rows) => {
          if (err) return reject(err);
          resolve({ rows, rowCount: rows.length });
        });
      } else {
        this.db.run(normalized, params, function (err) {
          if (err) return reject(err);
          resolve({
            rows: [],
            rowCount: this.changes,
            lastID: this.lastID,
          });
        });
      }
    });
  }

  all(sql, params = []) {
    return new Promise((resolve, reject) => {
      const normalized = this.normalizeQuery(sql);
      this.db.all(normalized, params, (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  }

  get(sql, params = []) {
    return new Promise((resolve, reject) => {
      const normalized = this.normalizeQuery(sql);
      this.db.get(normalized, params, (err, row) => {
        if (err) return reject(err);
        resolve(row || null);
      });
    });
  }

  run(sql, params = []) {
    return new Promise((resolve, reject) => {
      const normalized = this.normalizeQuery(sql);
      this.db.run(normalized, params, function (err) {
        if (err) return reject(err);
        resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  exec(sqlScript) {
    return new Promise((resolve, reject) => {
      this.db.exec(sqlScript, (err) => {
        if (err) return reject(err);
        resolve(true);
      });
    });
  }

  close() {
    return new Promise((resolve, reject) => {
      this.db.close((err) => {
        if (err) return reject(err);
        resolve(true);
      });
    });
  }
}

class PostgresAdapter {
  constructor(connectionString) {
    const { Pool } = require('pg');
    this.dialect = 'postgres';
    this.pool = new Pool({
      connectionString: connectionString || process.env.DATABASE_URL,
    });
  }

  async query(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return res;
  }

  async all(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return res.rows;
  }

  async get(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return res.rows[0] || null;
  }

  async run(sql, params = []) {
    const res = await this.pool.query(sql, params);
    return { changes: res.rowCount };
  }

  async exec(sqlScript) {
    await this.pool.query(sqlScript);
    return true;
  }

  async close() {
    await this.pool.end();
  }
}

function getDatabase() {
  if (adapter) return adapter;

  const dialect = (process.env.DATABASE_DIALECT || 'sqlite').toLowerCase();

  if (dialect === 'postgres' && process.env.DATABASE_URL) {
    try {
      adapter = new PostgresAdapter(process.env.DATABASE_URL);
      console.log('✓ Using PostgreSQL Database Adapter');
      return adapter;
    } catch (err) {
      console.warn('⚠️ Failed to initialize PostgreSQL adapter, falling back to SQLite:', err.message);
    }
  }

  let dbPath = process.env.SQLITE_DB_PATH || path.join(__dirname, 'risk_agent.sqlite');
  if (!path.isAbsolute(dbPath)) {
    // Always resolve relative to project root (one level up from database folder)
    dbPath = path.resolve(__dirname, '..', dbPath);
  }
  adapter = new SQLiteAdapter(dbPath);
  console.log(`✓ Using SQLite Database Adapter: ${dbPath}`);
  return adapter;
}

module.exports = {
  getDatabase,
  SQLiteAdapter,
  PostgresAdapter,
};
