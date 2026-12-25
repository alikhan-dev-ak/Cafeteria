// Customer + staff order endpoints.
const QRCode = require('qrcode');
const { AppError, asyncHandler } = require('../middleware/errors');
const orders = require('../services/orders');
const pricing = require('../services/pricing');
const db = require('../config/db');
const config = require('../config/config');
const orderModel = require('../models/orderModel');
const menu = require('../models/menuModel');

// The dining tables a customer can choose from (Table 1-20).
// A table is "busy" while it has an order that is not yet served or cancelled; it becomes free again
// automatically when staff mark that order completed (or cancelled).
const TABLE_COUNT = 20;
let ensured = null;
function ensureTables() {
  if (!ensured) {
    ensured = (async () => {
      await db.query(`CREATE TABLE IF NOT EXISTS cafe_tables (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT, table_number SMALLINT UNSIGNED NOT NULL, label VARCHAR(20) NOT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id), UNIQUE KEY uq_table_number (table_number)) ENGINE=InnoDB`);
      const nums = Array.from({ length: TABLE_COUNT }, (_, i) => i + 1);
      await db.query(`INSERT IGNORE INTO cafe_tables (table_number, label) VALUES ${nums.map(() => '(?, ?)').join(', ')}`,
        nums.flatMap((n) => [n, `Table ${n}`]));
    })().catch((e) => { ensured = null; throw e; });
  }
  return ensured;
}
exports.tables = asyncHandler(async (req, res) => {
  await ensureTables();
  const rows = await db.query(`SELECT ct.id, ct.table_number, ct.label,
    EXISTS (SELECT 1 FROM orders o WHERE o.table_id = ct.id AND o.status IN ('pending', 'preparing', 'ready')) AS busy
    FROM cafe_tables ct WHERE ct.is_active = 1 ORDER BY ct.table_number`);
  res.json({ tables: rows.map((t) => ({ ...t, busy: !!t.busy })) });
});

// The cafeteria's JazzCash / Easypaisa / bank details (from .env) that customers pay into.
exports.paymentInfo = (req, res) => res.json(config.payment);

// Live price breakdown for the cart.
exports.quote = asyncHandler(async (req, res) => {
  const q = await pricing.price(undefined, { items: req.body.items });
  delete q.lines;
  res.json(q);
});

exports.create = asyncHandler(async (req, res) => {
  const order = await orders.place(req.user, { ...req.valid, items: req.body.items });
  res.status(201).json({ order });
});

exports.mine = asyncHandler(async (req, res) => res.json({ orders: await orderModel.forUser(req.user.id) }));

async function loadVisible(req) {
  const order = await orderModel.get(Number(req.params.id) || 0);
  if (!order || (req.user.role === 'customer' && order.user_id !== req.user.id)) throw new AppError('Order not found', 404);
  return order;
}

exports.detail = asyncHandler(async (req, res) => {
  const order = await loadVisible(req);
  order.qr = await QRCode.toDataURL(order.pickup_code_display, { margin: 1, width: 280, color: { dark: '#2a1a12', light: '#ffffff' } });
  res.json({ order });
});

exports.cancel = asyncHandler(async (req, res) => {
  await loadVisible(req);
  res.json({ order: await orders.setStatus(Number(req.params.id), 'cancelled', req.user) });
});

// Re-add the items of an old order using TODAY's prices and availability.
exports.reorder = asyncHandler(async (req, res) => {
  const order = await loadVisible(req);
  const ids = order.items.map((i) => i.menu_item_id).filter(Boolean);
  const current = await menu.byIds(ids);
  const items = []; const skipped = [];
  for (const line of order.items) {
    const m = current.find((c) => c.id === line.menu_item_id);
    if (m && m.is_available) items.push({ ...m, qty: line.quantity }); else skipped.push(line.name);
  }
  res.json({ items, skipped });
});

// ---- staff / admin ----
exports.staffList = asyncHandler(async (req, res) => {
  res.json({ orders: await orderModel.forStaff({ status: req.query.status, date: req.query.date, q: String(req.query.q || '').trim() }) });
});
exports.setStatus = asyncHandler(async (req, res) => res.json({ order: await orders.setStatus(Number(req.params.id) || 0, req.valid.status, req.user) }));
exports.pickupLookup = asyncHandler(async (req, res) => res.json({ order: await orders.pickup(req.params.code, req.user, false) }));
exports.pickupConfirm = asyncHandler(async (req, res) => res.json({ order: await orders.pickup(req.valid.code, req.user, true), message: 'Order handed over' }));
