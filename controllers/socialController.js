// Reviews, favorites, contact form and a few public numbers for the home page.
const db = require('../config/db');
const menu = require('../models/menuModel');
const { AppError, asyncHandler } = require('../middleware/errors');

async function recalcRating(itemId) {
  await db.query(
    `UPDATE menu_items m SET rating_avg = COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.menu_item_id = m.id), 0),
     rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.menu_item_id = m.id) WHERE m.id = ?`, [itemId]);
}
exports.recalcRating = recalcRating;

exports.addReview = asyncHandler(async (req, res) => {
  const itemId = Number(req.params.id) || 0;
  if (!(await db.one('SELECT id FROM menu_items WHERE id = ?', [itemId]))) throw new AppError('This item does not exist', 404);
  const { rating, comment } = req.valid;
  await db.query(
    `INSERT INTO reviews (user_id, menu_item_id, rating, comment) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`, [req.user.id, itemId, rating, comment || null]);
  await recalcRating(itemId);
  res.status(201).json({ message: 'Thanks for your review!' });
});

exports.featuredReviews = asyncHandler(async (req, res) => {
  const rows = await db.query(
    `SELECT r.rating, r.comment, r.created_at, u.name AS user_name, m.name AS item_name, m.emoji
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN menu_items m ON m.id = r.menu_item_id
     WHERE r.rating >= 4 AND r.comment IS NOT NULL AND CHAR_LENGTH(r.comment) > 15
     ORDER BY r.rating DESC, r.updated_at DESC LIMIT 9`);
  res.json({ reviews: rows });
});

exports.listFavorites = asyncHandler(async (req, res) => {
  const ids = (await db.query('SELECT menu_item_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC', [req.user.id])).map((r) => r.menu_item_id);
  const items = await menu.byIds(ids);
  items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  res.json({ ids, items });
});

exports.toggleFavorite = asyncHandler(async (req, res) => {
  const itemId = Number(req.params.id) || 0;
  if (!(await db.one('SELECT id FROM menu_items WHERE id = ?', [itemId]))) throw new AppError('This item does not exist', 404);
  const del = await db.query('DELETE FROM favorites WHERE user_id = ? AND menu_item_id = ?', [req.user.id, itemId]);
  if (del.affectedRows) return res.json({ favorite: false });
  await db.query('INSERT IGNORE INTO favorites (user_id, menu_item_id) VALUES (?,?)', [req.user.id, itemId]);
  return res.json({ favorite: true });
});

exports.contact = asyncHandler(async (req, res) => {
  const { name, email, subject, message } = req.valid;
  await db.query('INSERT INTO contact_messages (user_id, name, email, subject, message) VALUES (?,?,?,?,?)', [req.user ? req.user.id : null, name, email, subject, message]);
  res.status(201).json({ message: "Thanks! Your message has been sent – we'll reply by email soon." });
});

exports.publicStats = asyncHandler(async (req, res) => {
  const s = await db.one(
    `SELECT (SELECT COUNT(*) FROM orders WHERE status = 'completed') AS orders_served,
            (SELECT COUNT(*) FROM menu_items) AS menu_items,
            (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
            (SELECT COALESCE(ROUND(AVG(rating), 1), 0) FROM reviews) AS avg_rating`);
  res.json(s);
});
