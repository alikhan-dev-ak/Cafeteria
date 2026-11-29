// Order read-queries (list / detail) with items, slot label, queue position and ETA.
const db = require('../config/db');
const config = require('../config/config');
const { placeholders, formatCode, fmt12 } = require('../utils/helpers');

const ORDER_SELECT = `SELECT o.*, ts.slot_date, ts.start_time, ts.end_time, u.name AS customer_name, u.email AS customer_email,
  (SELECT COUNT(*) FROM orders o2 WHERE o2.queue_date = o.queue_date AND o2.status IN ('pending','preparing') AND o2.id < o.id) AS queue_ahead
  FROM orders o JOIN time_slots ts ON ts.id = o.slot_id
  LEFT JOIN users u ON u.id = o.user_id`;

function eta(o) {
  if (['ready', 'completed', 'cancelled'].includes(o.status)) return 0;
  const prep = Math.max(3, ...o.items.map((i) => i.prep_minutes || 3));
  const per = config.cafe.prepMinutesPerOrder;
  return o.status === 'pending' ? prep + o.queue_ahead * per : prep + Math.floor((o.queue_ahead * per) / 2);
}

async function hydrate(orders) {
  if (!orders.length) return orders;
  const ids = orders.map((o) => o.id);
  const items = await db.query(
    `SELECT oi.*, m.emoji, m.image_url, m.prep_minutes FROM order_items oi LEFT JOIN menu_items m ON m.id = oi.menu_item_id
     WHERE oi.order_id IN (${placeholders(ids)}) ORDER BY oi.id`, ids);
  const by = {};
  items.forEach((i) => { (by[i.order_id] = by[i.order_id] || []).push(i); });
  orders.forEach((o) => {
    o.items = by[o.id] || [];
    o.pickup_code_display = formatCode(o.pickup_code);
    o.slot_label = `${fmt12(o.start_time)} – ${fmt12(o.end_time)}`;
    o.eta_minutes = eta(o);
  });
  return orders;
}

async function get(id) {
  const row = await db.one(`${ORDER_SELECT} WHERE o.id = ?`, [id]);
  if (!row) return null;
  await hydrate([row]);
  return row;
}

async function byPickupCode(code) {
  const row = await db.one(`${ORDER_SELECT} WHERE o.pickup_code = ?`, [code]);
  if (!row) return null;
  await hydrate([row]);
  return row;
}

const forUser = async (userId) => hydrate(await db.query(`${ORDER_SELECT} WHERE o.user_id = ? ORDER BY o.id DESC LIMIT 60`, [userId]));

async function forStaff({ status, date, q }) {
  const where = ['1=1']; const params = [];
  if (status && status !== 'all') { where.push('o.status = ?'); params.push(status); }
  if (date && date !== 'all') { where.push('o.queue_date = ?'); params.push(date); }
  if (q) { where.push('(o.order_number LIKE ? OR u.name LIKE ? OR u.email LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  return hydrate(await db.query(`${ORDER_SELECT} WHERE ${where.join(' AND ')} ORDER BY o.queue_date DESC, ts.start_time ASC, o.id ASC LIMIT 300`, params));
}

module.exports = { get, byPickupCode, forUser, forStaff };
