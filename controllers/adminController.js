// Admin / staff back-office endpoints: dashboard, catalogue management, deals, slots, users, messages, reviews, reports.
const crypto = require('crypto');
const { put, del } = require('@vercel/blob');
const PDFDocument = require('pdfkit');
const db = require('../config/db');
const menu = require('../models/menuModel');
const slots = require('../services/slots');
const { AppError, asyncHandler } = require('../middleware/errors');
const { ymd, addDays, csvCell, round2 } = require('../utils/helpers');
const { recalcRating } = require('./socialController');

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'category';

const uploadImage = async (file) => {
  if (!file) return null;

  const extensions = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
  };

  const extension = extensions[file.mimetype];

  if (!extension) {
    throw new AppError('Only JPG, PNG or WebP images are allowed', 400);
  }

  const blob = await put(
    `menu/${crypto.randomBytes(16).toString('hex')}${extension}`,
    file.buffer,
    {
      access: 'public',
      addRandomSuffix: true,
      contentType: file.mimetype
    }
  );

  return blob.url;
};

const removeUpload = async (url) => {
  if (!url || !url.includes('.blob.vercel-storage.com/')) return;

  try {
    await del(url);
  } catch (error) {
    console.error('Unable to delete old Blob image:', error.message);
  }
};

const id = (req) => Number(req.params.id) || 0;

// ------------------------------------------------------------------ dashboard
exports.stats = asyncHandler(async (req, res) => {
  const today = ymd();
  const kpi = await db.one(
    `SELECT
       (SELECT COALESCE(SUM(total),0) FROM orders WHERE status <> 'cancelled' AND DATE(created_at) = CURDATE()) AS revenue_today,
       (SELECT COUNT(*) FROM orders WHERE status <> 'cancelled' AND DATE(created_at) = CURDATE()) AS orders_today,
       (SELECT COALESCE(SUM(total),0) FROM orders WHERE status <> 'cancelled' AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')) AS revenue_month,
       (SELECT COUNT(*) FROM orders WHERE status IN ('pending','preparing','ready')) AS active_orders,
       (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
       (SELECT COUNT(*) FROM contact_messages WHERE is_read = 0) AS unread_messages`);
  const raw = await db.query(
    `SELECT DATE(created_at) AS d, ROUND(SUM(total),2) AS revenue, COUNT(*) AS orders FROM orders
     WHERE status <> 'cancelled' AND created_at >= CURDATE() - INTERVAL 13 DAY GROUP BY DATE(created_at)`);
  const byDay = Object.fromEntries(raw.map((r) => [r.d, r]));
  const daily = Array.from({ length: 14 }, (_, i) => { const d = addDays(today, i - 13); return { date: d, revenue: byDay[d] ? byDay[d].revenue : 0, orders: byDay[d] ? byDay[d].orders : 0 }; });
  const top = await db.query(
    `SELECT oi.name, SUM(oi.quantity) AS qty, ROUND(SUM(oi.line_total),2) AS revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id
     WHERE o.status <> 'cancelled' GROUP BY oi.name ORDER BY qty DESC LIMIT 8`);
  const peakRaw = await db.query(
    `SELECT HOUR(ts.start_time) AS h, COUNT(*) AS n FROM orders o JOIN time_slots ts ON ts.id = o.slot_id WHERE o.status <> 'cancelled' GROUP BY HOUR(ts.start_time)`);
  const peak = Array.from({ length: 13 }, (_, i) => ({ hour: i + 8, orders: (peakRaw.find((r) => r.h === i + 8) || { n: 0 }).n }));
  const status = await db.query('SELECT status, COUNT(*) AS n FROM orders GROUP BY status');
  res.json({ kpi, daily, top, peak, status });
});

// ------------------------------------------------------------------ menu items
exports.menuList = asyncHandler(async (req, res) => res.json({ items: await db.query(`${menu.ITEM_SELECT} ORDER BY m.category_id, m.id`) }));

const itemFields = (v) => [v.category_id, v.name, v.description || null, v.ingredients || null, v.price, v.emoji || '🍽️', v.is_veg, v.is_available, v.is_featured, v.prep_minutes, v.calories ?? null];


exports.menuCreate = asyncHandler(async (req, res) => {
  const v = req.valid;
  const image = await uploadImage(req.file);

  const r = await db.query(
    `INSERT INTO menu_items (category_id, name, description, ingredients, price, emoji, is_veg, is_available, is_featured, prep_minutes, calories, image_url)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [...itemFields(v), image]
  );

  res.status(201).json({ item: await menu.byId(r.insertId) });
});



exports.menuUpdate = asyncHandler(async (req, res) => {
  const old = await db.one(
    'SELECT image_url FROM menu_items WHERE id = ?',
    [id(req)]
  );

  if (!old) throw new AppError('Item not found', 404);

  const v = req.valid;
  let image = old.image_url;

  if (req.file) {
    image = await uploadImage(req.file);
  } else if (req.body.remove_image === '1') {
    image = null;
  }

  await db.query(
    `UPDATE menu_items SET category_id=?, name=?, description=?, ingredients=?, price=?, emoji=?, is_veg=?, is_available=?, is_featured=?, prep_minutes=?, calories=?, image_url=? WHERE id=?`,
    [...itemFields(v), image, id(req)]
  );

  if (image !== old.image_url) {
    await removeUpload(old.image_url);
  }

  res.json({ item: await menu.byId(id(req)) });
});

exports.menuStock = asyncHandler(async (req, res) => {
  const r = await db.query('UPDATE menu_items SET is_available = ? WHERE id = ?', [req.valid.is_available, id(req)]);
  if (!r.affectedRows) throw new AppError('Item not found', 404);
  res.json({ ok: true });
});


exports.menuDelete = asyncHandler(async (req, res) => {
  const old = await db.one(
    'SELECT image_url FROM menu_items WHERE id = ?',
    [id(req)]
  );

  if (!old) throw new AppError('Item not found', 404);

  await db.query(
    'DELETE FROM menu_items WHERE id = ?',
    [id(req)]
  );

  await removeUpload(old.image_url);

  res.json({ ok: true });
});


// ------------------------------------------------------------------ categories
exports.categoryList = asyncHandler(async (req, res) => res.json({
  categories: await db.query('SELECT c.*, (SELECT COUNT(*) FROM menu_items m WHERE m.category_id = c.id) AS item_count FROM categories c ORDER BY c.sort_order, c.id'),
}));
exports.categoryCreate = asyncHandler(async (req, res) => {
  const v = req.valid;
  const r = await db.query('INSERT INTO categories (name, slug, emoji, description, sort_order, is_active) VALUES (?,?,?,?,?,?)', [v.name, slugify(v.name), v.emoji, v.description || null, v.sort_order, v.is_active]);
  res.status(201).json({ id: r.insertId });
});
exports.categoryUpdate = asyncHandler(async (req, res) => {
  const v = req.valid;
  const r = await db.query('UPDATE categories SET name=?, slug=?, emoji=?, description=?, sort_order=?, is_active=? WHERE id=?', [v.name, slugify(v.name), v.emoji, v.description || null, v.sort_order, v.is_active, id(req)]);
  if (!r.affectedRows) throw new AppError('Category not found', 404);
  res.json({ ok: true });
});
exports.categoryDelete = asyncHandler(async (req, res) => {
  try { await db.query('DELETE FROM categories WHERE id = ?', [id(req)]); } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') throw new AppError('This category still has menu items – move or delete them first', 409);
    throw e;
  }
  res.json({ ok: true });
});

// ------------------------------------------------------------------ deals
exports.dealList = asyncHandler(async (req, res) => res.json({
  deals: await db.query('SELECT d.*, m.name AS item_name, m.emoji FROM deals d JOIN menu_items m ON m.id = d.menu_item_id ORDER BY d.id DESC'),
}));
exports.dealSave = asyncHandler(async (req, res) => {
  const v = req.valid;
  if (v.end_date < v.start_date) throw new AppError('End date must be on or after the start date', 422);
  const args = [v.title, v.description || null, v.menu_item_id, v.discount_percent, v.start_date, v.end_date, v.is_active];
  if (req.params.id) {
    const r = await db.query('UPDATE deals SET title=?, description=?, menu_item_id=?, discount_percent=?, start_date=?, end_date=?, is_active=? WHERE id=?', [...args, id(req)]);
    if (!r.affectedRows) throw new AppError('Deal not found', 404);
    return res.json({ ok: true });
  }
  const r = await db.query('INSERT INTO deals (title, description, menu_item_id, discount_percent, start_date, end_date, is_active) VALUES (?,?,?,?,?,?,?)', args);
  return res.status(201).json({ id: r.insertId });
});
exports.dealDelete = asyncHandler(async (req, res) => { await db.query('DELETE FROM deals WHERE id = ?', [id(req)]); res.json({ ok: true }); });

// ------------------------------------------------------------------ time slots
exports.slotList = asyncHandler(async (req, res) => { const date = req.query.date || ymd(); res.json({ date, slots: await slots.listSlots(date) }); });
exports.slotUpdate = asyncHandler(async (req, res) => {
  const r = await db.query('UPDATE time_slots SET capacity = ? WHERE id = ? AND booked <= ?', [req.valid.capacity, id(req), req.valid.capacity]);
  if (!r.affectedRows) throw new AppError('Capacity cannot be lower than the orders already booked in that slot', 409);
  res.json({ ok: true });
});
exports.slotBulk = asyncHandler(async (req, res) => {
  slots.assertDateAllowed(req.valid.date);
  await slots.ensureSlots(req.valid.date);
  const r = await db.query('UPDATE time_slots SET capacity = ? WHERE slot_date = ? AND booked <= ?', [req.valid.capacity, req.valid.date, req.valid.capacity]);
  res.json({ updated: r.affectedRows });
});

// ------------------------------------------------------------------ users
exports.userList = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = await db.query(
    `SELECT u.id, u.name, u.email, u.phone, u.role, u.is_active, u.wallet_balance, u.created_at,
            (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id) AS order_count
     FROM users u WHERE (? = '' OR u.name LIKE ? OR u.email LIKE ?) ORDER BY u.id LIMIT 300`, [q, `%${q}%`, `%${q}%`]);
  res.json({ users: rows });
});
exports.userUpdate = asyncHandler(async (req, res) => {
  if (id(req) === req.user.id) throw new AppError('You cannot change your own role or status', 409);
  const r = await db.query('UPDATE users SET role = ?, is_active = ? WHERE id = ?', [req.valid.role, req.valid.is_active, id(req)]);
  if (!r.affectedRows) throw new AppError('User not found', 404);
  res.json({ ok: true });
});
exports.userDelete = asyncHandler(async (req, res) => {
  if (id(req) === req.user.id) throw new AppError('You cannot delete your own account', 409);
  await db.query('DELETE FROM users WHERE id = ?', [id(req)]);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ messages & reviews
exports.messageList = asyncHandler(async (req, res) => res.json({ messages: await db.query('SELECT * FROM contact_messages ORDER BY id DESC LIMIT 200') }));
exports.messageRead = asyncHandler(async (req, res) => { await db.query('UPDATE contact_messages SET is_read = ? WHERE id = ?', [req.valid.is_read, id(req)]); res.json({ ok: true }); });
exports.messageDelete = asyncHandler(async (req, res) => { await db.query('DELETE FROM contact_messages WHERE id = ?', [id(req)]); res.json({ ok: true }); });
exports.reviewList = asyncHandler(async (req, res) => res.json({
  reviews: await db.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS user_name, u.email AS user_email, m.name AS item_name
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN menu_items m ON m.id = r.menu_item_id ORDER BY r.id DESC LIMIT 200`),
}));
exports.reviewDelete = asyncHandler(async (req, res) => {
  const r = await db.one('SELECT menu_item_id FROM reviews WHERE id = ?', [id(req)]);
  if (!r) throw new AppError('Review not found', 404);
  await db.query('DELETE FROM reviews WHERE id = ?', [id(req)]);
  await recalcRating(r.menu_item_id);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ reports (CSV / PDF)
exports.report = asyncHandler(async (req, res) => {
  const type = req.query.type === 'items' ? 'items' : 'orders';
  const format = req.query.format === 'pdf' ? 'pdf' : 'csv';
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : ymd();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : addDays(to, -29);
  let title; let headers; let rows;
  if (type === 'orders') {
    title = `Orders report ${from} to ${to}`;
    headers = ['Order', 'Date', 'Customer', 'Pickup slot', 'Payment', 'Status', 'Total (PKR)'];
    const data = await db.query(
      `SELECT o.order_number, o.queue_date, COALESCE(u.name,'(deleted user)') AS customer, ts.start_time, o.payment_method, o.status, o.total
       FROM orders o JOIN time_slots ts ON ts.id = o.slot_id LEFT JOIN users u ON u.id = o.user_id
       WHERE o.queue_date BETWEEN ? AND ? ORDER BY o.queue_date, ts.start_time, o.id`, [from, to]);
    rows = data.map((r) => [r.order_number, r.queue_date, r.customer, r.start_time.slice(0, 5), r.payment_method, r.status, Math.round(r.total)]);
    const sum = round2(data.filter((r) => r.status !== 'cancelled').reduce((s, r) => s + r.total, 0));
    rows.push(['', '', '', '', '', 'Total (excl. cancelled)', Math.round(sum)]);
  } else {
    title = `Items sold ${from} to ${to}`;
    headers = ['Item', 'Quantity sold', 'Revenue (PKR)'];
    const data = await db.query(
      `SELECT oi.name, SUM(oi.quantity) AS qty, ROUND(SUM(oi.line_total),2) AS revenue FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.status <> 'cancelled' AND o.queue_date BETWEEN ? AND ? GROUP BY oi.name ORDER BY qty DESC`, [from, to]);
    rows = data.map((r) => [r.name, r.qty, Math.round(r.revenue)]);
  }
  const filename = `${type}-report-${from}_to_${to}.${format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  if (format === 'csv') {
    res.type('text/csv; charset=utf-8');
    return res.send('﻿' + [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'));
  }
  res.type('application/pdf');
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  doc.pipe(res);
  doc.fontSize(18).text('Kettle & Crumb Cafeteria').fontSize(12).fillColor('#555').text(title).moveDown();
  const colW = (doc.page.width - 80) / headers.length;
  const drawRow = (cells, bold) => {
    if (doc.y > doc.page.height - 70) doc.addPage();
    const y = doc.y;
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor('#000');
    cells.forEach((c, i) => doc.text(String(c), 40 + i * colW, y, { width: colW - 6, lineBreak: false, ellipsis: true }));
    doc.y = y + 16;
  };
  drawRow(headers, true);
  doc.moveTo(40, doc.y - 4).lineTo(doc.page.width - 40, doc.y - 4).strokeColor('#999').stroke();
  rows.forEach((r) => drawRow(r, false));
  doc.end();
  return undefined;
});
