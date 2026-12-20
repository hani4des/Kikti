const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const isVercel = Boolean(process.env.VERCEL);
const defaultDbPath = isVercel ? '/tmp/kikati.db' : './database/kikati.db';
const dbPath = path.resolve(process.env.DB_PATH || defaultDbPath);
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);
  try {
    db.exec('ALTER TABLE testimonials ADD COLUMN customer_email TEXT;');
  } catch { /* column already exists */ }
}

initSchema();

module.exports = { db, initSchema };
