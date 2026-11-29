// Profile, wallet and notifications for the signed-in customer.
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errors');
const { publicUser } = require('./authController');

exports.updateProfile = asyncHandler(async (req, res) => {
  const { name, phone } = req.valid;
  await db.query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone || null, req.user.id]);
  res.json({ user: publicUser(await db.one('SELECT * FROM users WHERE id = ?', [req.user.id])) });
});

exports.changePassword = asyncHandler(async (req, res) => {
  const { current_password, new_password } = req.valid;
  const u = await db.one('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(current_password, u.password_hash))) throw new AppError('Your current password is incorrect', 400, { current_password: 'Incorrect password' });
  await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(new_password, 10), req.user.id]);
  res.json({ message: 'Password changed' });
});

// Demo wallet top-up (no payment gateway is connected – replace with a real one for production).
exports.topUp = asyncHandler(async (req, res) => {
  await db.query('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?', [req.valid.amount, req.user.id]);
  const u = await db.one('SELECT * FROM users WHERE id = ?', [req.user.id]);
  res.json({ user: publicUser(u), message: `Rs ${Math.round(req.valid.amount).toLocaleString('en-PK')} added to your wallet` });
});

exports.notifications = asyncHandler(async (req, res) => {
  const items = await db.query('SELECT id, order_id, type, title, body, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20', [req.user.id]);
  const unread = await db.one('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ items, unread: unread.n });
});

exports.readNotifications = asyncHandler(async (req, res) => {
  await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
  res.json({ ok: true });
});
