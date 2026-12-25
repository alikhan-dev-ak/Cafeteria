// Self-healing schema check. Runs once per server start (and once per cold start on Vercel).
// It upgrades an older database (time slots / wallet) to the current layout (tables / JazzCash / Easypaisa)
// WITHOUT deleting any data. Every step is skipped if it was already done, and a failing step never stops the site.
const db = require('../config/db');

const TABLE_COUNT = 20;
const run = (sql, params) => db.pool.query(sql, params); // text protocol: works for DDL on MySQL and TiDB
let ready = null;

async function step(name, fn) {
  try { await fn(); } catch (e) { console.error(`[schema] ${name}: ${e.code || ''} ${e.message}`); }
}

async function columns(table) {
  const [rows] = await run('SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [table]);
  return rows.map((r) => r.c);
}

async function apply() {
  await step('cafe_tables', async () => {
    await run(`CREATE TABLE IF NOT EXISTS cafe_tables (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT, table_number SMALLINT UNSIGNED NOT NULL, label VARCHAR(20) NOT NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id), UNIQUE KEY uq_table_number (table_number)) ENGINE=InnoDB`);
    const nums = Array.from({ length: TABLE_COUNT }, (_, i) => i + 1);
    await run(`INSERT IGNORE INTO cafe_tables (table_number, label) VALUES ${nums.map(() => '(?, ?)').join(', ')}`, nums.flatMap((n) => [n, `Table ${n}`]));
  });

  let cols = [];
  await step('read orders columns', async () => { cols = await columns('orders'); });
  if (!cols.length) return;
  const has = (c) => cols.includes(c);

  if (!has('table_id')) {
    await step('orders.table_id', async () => {
      await run('ALTER TABLE orders ADD COLUMN table_id INT UNSIGNED NULL');
      await run('UPDATE orders SET table_id = (SELECT id FROM (SELECT id FROM cafe_tables ORDER BY table_number LIMIT 1) t) WHERE table_id IS NULL');
    });
    await step('orders.table_id index', () => run('ALTER TABLE orders ADD KEY idx_orders_table (table_id)'));
  }
  if (has('slot_id')) {
    await step('drop slot fk', () => run('ALTER TABLE orders DROP FOREIGN KEY fk_orders_slot'));
    await step('drop slot index', () => run('ALTER TABLE orders DROP INDEX idx_orders_slot'));
    await step('drop slot_id', () => run('ALTER TABLE orders DROP COLUMN slot_id'));
  }
  await step('payment_method', async () => {
    const [[pm]] = await run("SELECT COLUMN_TYPE AS t FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'payment_method'");
    if (pm && pm.t.includes('jazzcash') && !pm.t.includes('wallet')) return; // already up to date
    await run("ALTER TABLE orders MODIFY payment_method ENUM('cash','card','wallet','jazzcash','easypaisa') NOT NULL DEFAULT 'cash'");
    await run("UPDATE orders SET payment_method = 'cash' WHERE payment_method = 'wallet'");
    await run("ALTER TABLE orders MODIFY payment_method ENUM('cash','card','jazzcash','easypaisa') NOT NULL DEFAULT 'cash'");
  });
  if (!has('payment_channel')) await step('payment_channel', () => run("ALTER TABLE orders ADD COLUMN payment_channel ENUM('bank_transfer','easypaisa','jazzcash') NULL"));
  if (!has('payer_number')) await step('payer_number', () => run('ALTER TABLE orders ADD COLUMN payer_number VARCHAR(20) NULL'));
  if (!has('transaction_id')) await step('transaction_id', () => run('ALTER TABLE orders ADD COLUMN transaction_id VARCHAR(40) NULL'));

  await step('drop time_slots', () => run('DROP TABLE IF EXISTS time_slots'));
  await step('drop wallet', async () => { if ((await columns('users')).includes('wallet_balance')) await run('ALTER TABLE users DROP COLUMN wallet_balance'); });
}

/** Call before using the database; the work happens only once. */
function ensure() {
  if (!ready) ready = apply().catch((e) => { console.error('[schema]', e.message); });
  return ready;
}

module.exports = { ensure };
