// Order lifecycle: placing (transactional), status changes, cancellation + refunds, QR hand-over.
const crypto = require('crypto');
const db = require('../config/db');
const { AppError } = require('../middleware/errors');
const { pad, normalizeCode } = require('../utils/helpers');
const pricing = require('./pricing');
const slots = require('./slots');
const realtime = require('./realtime');
const orderModel = require('../models/orderModel');

const FLOW = { pending: ['preparing', 'cancelled'], preparing: ['ready', 'cancelled'], ready: ['completed', 'cancelled'], completed: [], cancelled: [] };
const MESSAGES = {
  pending: ['Order placed', 'We have your order and will start it shortly.'],
  preparing: ['Your order is being prepared', 'The kitchen has started on your order.'],
  ready: ['Your order is ready! 🎉', 'Show your QR code at the counter to pick it up.'],
  completed: ['Order collected', 'Enjoy your meal – thanks for ordering with us!'],
  cancelled: ['Order cancelled', 'Your order was cancelled. Any payment has been returned.'],
};

async function notify(ex, order, status) {
  const [title, body] = MESSAGES[status];
  await ex.q('INSERT INTO notifications (user_id, order_id, type, title, body) VALUES (?,?,?,?,?)', [order.user_id, order.id, 'order', `${title} (#${order.queue_number})`, body]);
}

async function create(ex, user, body) {
  const slot = await ex.one('SELECT * FROM time_slots WHERE id = ? FOR UPDATE', [body.slot_id]);
  if (!slot) throw new AppError('Please choose a pickup time slot', 400);
  slots.assertDateAllowed(slot.slot_date);
  if (slots.isLocked(slot)) throw new AppError('That pickup slot is too soon or has passed – choose a later one', 409);
  if (slot.booked >= slot.capacity) throw new AppError('That slot just filled up – please choose another', 409);

  const pr = await pricing.price(ex, { items: body.items });

  let paymentStatus = 'pending';
  if (body.payment_method === 'wallet') {
    const r = await ex.q('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ? AND wallet_balance >= ?', [pr.total, user.id, pr.total]);
    if (!r.affectedRows) throw new AppError('Your wallet balance is too low for this order', 402);
    paymentStatus = 'paid';
  } else if (body.payment_method === 'card') {
    paymentStatus = 'paid'; // card payment is simulated – plug a real gateway (Stripe etc.) in here
  }

  await ex.q('UPDATE time_slots SET booked = booked + 1 WHERE id = ?', [slot.id]);
  const { n } = await ex.one('SELECT COALESCE(MAX(queue_number), 0) + 1 AS n FROM orders WHERE queue_date = ? FOR UPDATE', [slot.slot_date]);
  const orderNumber = `KC${slot.slot_date.replace(/-/g, '').slice(2)}${pad(n, 3)}`;
  const pickupCode = crypto.randomBytes(6).toString('hex').toUpperCase();

  const res = await ex.q(
    `INSERT INTO orders (order_number, queue_date, queue_number, user_id, slot_id, subtotal, combo_discount, tax, total,
       payment_method, payment_status, pickup_code, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [orderNumber, slot.slot_date, n, user.id, slot.id, pr.subtotal, pr.comboDiscount, pr.tax, pr.total,
      body.payment_method, paymentStatus, pickupCode, body.notes || null]);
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
      await ex.q('UPDATE time_slots SET booked = GREATEST(booked - 1, 0) WHERE id = ?', [o.slot_id]);
      if (o.user_id) {
        if (o.payment_method === 'wallet' && o.payment_status === 'paid') await ex.q('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?', [o.total, o.user_id]);
      }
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

/** Staff scans / types a pickup code. `confirm` = hand the order over (complete it). */
async function pickup(rawCode, actor, confirm) {
  const code = normalizeCode(rawCode);
  if (code.length !== 12) throw new AppError('That pickup code is not valid – it has 12 letters/numbers', 400);
  const order = await orderModel.byPickupCode(code);
  if (!order) throw new AppError('No order matches that pickup code', 404);
  if (!confirm) return order;
  if (order.status === 'completed') throw new AppError(`Order #${order.queue_number} was already handed over`, 409);
  if (order.status === 'cancelled') throw new AppError(`Order #${order.queue_number} was cancelled`, 409);
  if (order.status !== 'ready') throw new AppError(`Order #${order.queue_number} is still ${order.status} – mark it Ready first`, 409);
  return setStatus(order.id, 'completed', actor);
}

module.exports = { place, setStatus, pickup, FLOW };
