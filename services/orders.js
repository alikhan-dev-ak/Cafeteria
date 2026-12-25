// Order lifecycle: placing (transactional), status changes, cancellation + refunds, QR hand-over.
const crypto = require('crypto');
const db = require('../config/db');
const { AppError } = require('../middleware/errors');
const { pad, ymd, normalizeCode } = require('../utils/helpers');
const pricing = require('./pricing');
const realtime = require('./realtime');
const orderModel = require('../models/orderModel');

const FLOW = { pending: ['preparing', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['completed', 'cancelled'], completed: [], cancelled: [] };
const MESSAGES = {
  pending: ['Order placed', 'We have your order and will start it shortly.'],
  preparing: ['Your order is being prepared', 'The kitchen has started on your order.'],
  ready: ['Your order is ready! 🎉', 'Please stay at your table – we will bring it over. Show your QR code to our staff if asked.'],
  completed: ['Order served', 'Enjoy your meal – thanks for ordering with us!'],
  cancelled: ['Order cancelled', 'Your order was cancelled. If you already paid online, the cafeteria will refund you.'],
};

async function notify(ex, order, status) {
  const [title, body] = MESSAGES[status];
  await ex.q('INSERT INTO notifications (user_id, order_id, type, title, body) VALUES (?,?,?,?,?)', [order.user_id, order.id, 'order', `${title} (#${order.queue_number})`, body]);
}

const PHONE = /^03\d{9}$/;

/** Checks the payment details sent by the customer and returns what is stored on the order. */
function checkPayment(b) {
  if (b.payment_method === 'cash') return { channel: null, payer: null, tid: null };
  let channel = b.payment_method;
  if (channel === 'card') {
    channel = b.payment_channel;
    if (!['bank_transfer', 'easypaisa', 'jazzcash'].includes(channel)) throw new AppError('Choose how you will pay: Bank Transfer, Easypaisa or JazzCash', 400);
  }
  const tid = String(b.transaction_id || '').trim();
  if (!/^[A-Za-z0-9-]{6,40}$/.test(tid)) throw new AppError('Enter the transaction ID from your payment receipt (6–40 letters or numbers)', 400);
  let payer = null;
  if (channel !== 'bank_transfer') {
    payer = String(b.payer_number || '').replace(/[\s-]/g, '').replace(/^(\+92|0092|92)/, '0');
    if (!PHONE.test(payer)) throw new AppError('Enter the mobile number you paid from, e.g. 03XX-XXXXXXX', 400);
  }
  return { channel, payer, tid };
}

async function create(ex, user, body) {
  // Lock the table row so two customers cannot take the same table at the same moment.
  const table = await ex.one('SELECT * FROM cafe_tables WHERE id = ? AND is_active = 1 FOR UPDATE', [body.table_id]);
  if (!table) throw new AppError('Please choose your table', 400);
  const taken = await ex.one("SELECT id FROM orders WHERE table_id = ? AND status IN ('pending', 'preparing', 'ready') LIMIT 1", [table.id]);
  if (taken) throw new AppError(`${table.label} is occupied right now. Please choose another table.`, 409);
  const pay = checkPayment(body);

  const pr = await pricing.price(ex, { items: body.items });

  // Online payments stay "pending" until staff have checked the transaction ID; cash is paid at the counter.
  // Either way the order becomes "paid" when it is served (see setStatus).
  const today = ymd();
  const { n } = await ex.one('SELECT COALESCE(MAX(queue_number), 0) + 1 AS n FROM orders WHERE queue_date = ? FOR UPDATE', [today]);
  const orderNumber = `KC${today.replace(/-/g, '').slice(2)}${pad(n, 3)}`;
  const pickupCode = crypto.randomBytes(6).toString('hex').toUpperCase();

  const res = await ex.q(
    `INSERT INTO orders (order_number, queue_date, queue_number, user_id, table_id, subtotal, combo_discount, tax, total,
       payment_method, payment_channel, payer_number, transaction_id, payment_status, pickup_code, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [orderNumber, today, n, user.id, table.id, pr.subtotal, pr.comboDiscount, pr.tax, pr.total,
      body.payment_method, pay.channel, pay.payer, pay.tid, 'pending', pickupCode, body.notes || null]);
  const orderId = res.insertId;

  const vals = pr.lines.flatMap((l) => [orderId, l.menu_item_id, l.name, l.unit_price, l.quantity, l.line_total, l.combo ? 'COMBO' : null]);
  await ex.q(`INSERT INTO order_items (order_id, menu_item_id, name, unit_price, quantity, line_total, combo_group) VALUES ${pr.lines.map(() => '(?,?,?,?,?,?,?)').join(',')}`, vals);

  await notify(ex, { id: orderId, user_id: user.id, queue_number: n }, 'pending');
  return orderId;
}

async function place(user, body) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const id = await db.tx((ex) => create(ex, user, body));
      const order = await orderModel.get(id);
      realtime.toStaff('order:new', { id: order.id, queue_number: order.queue_number, customer_name: order.customer_name, total: order.total });
      realtime.toUser(user.id, 'notification', { title: 'Order placed' });
      return order;
    } catch (e) {
      // two customers grabbed the same queue number at the same instant – just retry
      if (e.code === 'ER_DUP_ENTRY' && /uq_orders_queue/.test(e.message) && attempt < 3) continue;
      throw e;
    }
  }
}

/** Move an order to a new status (forward only, or cancel). `actor` is the logged-in user. */
async function setStatus(orderId, next, actor) {
  const updated = await db.tx(async (ex) => {
    const o = await ex.one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (!o) throw new AppError('Order not found', 404);
    const isStaff = actor.role !== 'customer';
    if (!isStaff && (o.user_id !== actor.id || next !== 'cancelled' || o.status !== 'pending')) {
      throw new AppError('You can only cancel your own order while it is still pending', 403);
    }
    if (!FLOW[o.status].includes(next)) throw new AppError(`An order that is ${o.status} cannot be changed to ${next}`, 409);

    if (next === 'completed') {
      await ex.q("UPDATE orders SET status = 'completed', payment_status = 'paid', completed_at = NOW() WHERE id = ?", [o.id]);
    } else if (next === 'cancelled') {
      await ex.q('UPDATE orders SET status = ?, payment_status = ? WHERE id = ?', ['cancelled', o.payment_status === 'paid' ? 'refunded' : o.payment_status, o.id]);
    } else {
      await ex.q('UPDATE orders SET status = ? WHERE id = ?', [next, o.id]);
    }
    if (o.user_id) await notify(ex, o, next);
    return o;
  });

  const order = await orderModel.get(orderId);
  const payload = { id: order.id, status: order.status, queue_number: order.queue_number, eta_minutes: order.eta_minutes };
  realtime.toUser(updated.user_id, 'order:update', payload);
  realtime.toUser(updated.user_id, 'notification', { title: MESSAGES[next][0] });
  realtime.toStaff('order:updated', payload);
  return order;
}

/** Staff scans / types the order's QR code. `confirm` = hand the order over (complete it). */
async function pickup(rawCode, actor, confirm) {
  const code = normalizeCode(rawCode);
  if (code.length !== 12) throw new AppError('That order code is not valid – it has 12 letters/numbers', 400);
  const order = await orderModel.byPickupCode(code);
  if (!order) throw new AppError('No order matches that code', 404);
  if (!confirm) return order;
  if (order.status === 'completed') throw new AppError(`Order #${order.queue_number} was already handed over`, 409);
  if (order.status === 'cancelled') throw new AppError(`Order #${order.queue_number} was cancelled`, 409);
  if (order.status !== 'ready') throw new AppError(`Order #${order.queue_number} is still ${order.status} – mark it Ready first`, 409);
  return setStatus(order.id, 'completed', actor);
}

module.exports = { place, setStatus, pickup, FLOW };
