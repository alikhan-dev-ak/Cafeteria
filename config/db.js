// MySQL connection pool. All queries go through prepared statements (pool.execute).
const mysql = require('mysql2/promise');
const { db } = require('./config');

const { pool: poolSize, ...dbOpts } = db;
const pool = mysql.createPool({
  ...dbOpts,
  waitForConnections: true,
  connectionLimit: poolSize,
  decimalNumbers: true, // DECIMAL columns come back as JS numbers
  charset: 'utf8mb4',
  dateStrings: ['DATE'], // DATE columns stay 'YYYY-MM-DD' strings (no timezone shifting)
});

// mysql2 rejects `undefined` and booleans in prepared statements – normalise them.
const clean = (params = []) => params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));

async function query(sql, params) {
  const [rows] = await pool.execute(sql, clean(params));
  return rows;
}

async function one(sql, params) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

/** Run `fn({ q, one })` inside a transaction. Rolls back on any thrown error. */
async function tx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const q = async (sql, params) => (await conn.execute(sql, clean(params)))[0];
    const first = async (sql, params) => (await q(sql, params))[0] || null;
    const result = await fn({ q, one: first });
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, one, tx };
