const path = require('path');
const fs = require('fs');
const { createClient } = require('@libsql/client');

const isVercel = Boolean(process.env.VERCEL);
const tursoUrl = (process.env.TURSO_DATABASE_URL || '').trim();
const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();

let dbUrl;
if (tursoUrl) {
  dbUrl = tursoUrl;
} else {
  const defaultLocal = isVercel ? '/tmp/kikati.db' : './database/kikati.db';
  const resolved = path.resolve(process.env.DB_PATH || defaultLocal);
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  dbUrl = `file:${resolved}`;
}

const client = createClient({
  url: dbUrl,
  ...(tursoToken ? { authToken: tursoToken } : {})
});

function normalizeRows(rows) {
  return (rows || []).map(r => {
    const obj = {};
    for (const [k, v] of Object.entries(r)) {
      obj[k] = typeof v === 'bigint' ? Number(v) : v;
    }
    return obj;
  });
}

async function queryAll(sql, args = []) {
  const res = await client.execute({ sql, args });
  return normalizeRows(res.rows);
}

async function queryOne(sql, args = []) {
  const rows = await queryAll(sql, args);
  return rows[0] || null;
}

async function execute(sql, args = []) {
  const res = await client.execute({ sql, args });
  return {
    lastInsertRowid: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : null,
    rowsAffected: res.rowsAffected || 0
  };
}

async function initSchema() {
  const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  await client.executeMultiple(schemaSql);
  try {
    await client.execute('ALTER TABLE testimonials ADD COLUMN customer_email TEXT');
  } catch { /* column already exists */ }
}

module.exports = { client, queryAll, queryOne, execute, initSchema };
