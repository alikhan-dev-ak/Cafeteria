// npm run demo-data  – OPTIONAL. Adds ~14 days of sample orders so the admin dashboard charts are not empty.
// Pass --force to run even if orders already exist.
const crypto = require('crypto');
const db = require('../config/db');
const config = require('../config/config');
const slots = require('../services/slots');
const { ymd, addDays, pad, round2 } = require('../utils/helpers');

const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pickOne = (arr) => arr[rnd(0, arr.length - 1)];
const sql = (d) => `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

(async () => {
  try {
    if ((await db.one('SELECT COUNT(*) AS n FROM orders')).n > 0 && !process.argv.includes('--force')) { console.log('Orders already exist – nothing to do (use --force to add more).'); return; }
    const items = await db.query('SELECT id, name, price FROM menu_items WHERE is_available = 1');
    const users = await db.query("SELECT id FROM users WHERE role = 'customer'");
    const today = ymd();
    let total = 0;
    for (let off = -13; off <= 0; off += 1) {
      const date = addDays(today, off);
      await slots.ensureSlots(date);
      const daySlots = await db.query('SELECT * FROM time_slots WHERE slot_date = ? ORDER BY start_time', [date]);
      let queue = (await db.one('SELECT COALESCE(MAX(queue_number),0) AS n FROM orders WHERE queue_date = ?', [date])).n;
      const count = rnd(7, 16) + (off > -4 ? 3 : 0);
      for (let k = 0; k < count; k += 1) {
        const hour = Math.random() < 0.55 ? rnd(11, 13) : rnd(config.cafe.openHour, config.cafe.closeHour - 1);
        const cands = daySlots.filter((s) => Number(s.start_time.slice(0, 2)) === hour);
        const slot = pickOne(cands.length ? cands : daySlots);
        const lines = []; const used = new Set();
        for (let i = rnd(1, 4); i > 0; i -= 1) { const it = pickOne(items); if (!used.has(it.id)) { used.add(it.id); lines.push({ it, qty: rnd(1, 2) }); } }
        const subtotal = round2(lines.reduce((s, l) => s + l.it.price * l.qty, 0));
        const tax = Math.round(subtotal * config.cafe.taxRate); const grand = round2(subtotal + tax);
        const [h, m] = slot.start_time.split(':').map(Number);
        const created = new Date(`${date}T00:00:00`); created.setHours(h, m - rnd(10, 40));
        let status = 'completed';
        if (off === 0) status = created > new Date() ? 'pending' : pickOne(['pending', 'preparing', 'ready', 'completed']);
        else if (Math.random() < 0.04) status = 'cancelled';
        queue += 1;
        const method = pickOne(['cash', 'card', 'wallet']);
        const r = await db.query(
          `INSERT INTO orders (order_number, queue_date, queue_number, user_id, slot_id, status, subtotal, tax, total, payment_method, payment_status, pickup_code, completed_at, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [`KC${date.replace(/-/g, '').slice(2)}${pad(queue, 3)}`, date, queue, pickOne(users).id, slot.id, status, subtotal, tax, grand, method,
            status === 'completed' ? 'paid' : status === 'cancelled' ? 'refunded' : method === 'cash' ? 'pending' : 'paid',
            crypto.randomBytes(6).toString('hex').toUpperCase(), status === 'completed' ? sql(created) : null, sql(created)]);
        for (const l of lines) await db.query('INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, line_total) VALUES (?,?,?,?,?,?)', [r.insertId, l.it.id, l.it.name, l.it.price, l.qty, round2(l.it.price * l.qty)]);
        if (status !== 'cancelled') await db.query('UPDATE time_slots SET booked = booked + 1 WHERE id = ?', [slot.id]);
        total += 1;
      }
    }
    console.log(`✔ Added ${total} demo orders across the last 14 days.`);
  } catch (e) { console.error('✖ Demo data failed:', e.sqlMessage || e.message); process.exitCode = 1; } finally { await db.pool.end(); }
})();
