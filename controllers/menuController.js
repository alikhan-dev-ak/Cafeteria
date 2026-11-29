// Public menu, categories and deals.
const db = require('../config/db');
const menu = require('../models/menuModel');
const { AppError, asyncHandler } = require('../middleware/errors');

exports.list = asyncHandler(async (req, res) => res.json({ items: await menu.list(req.query) }));

exports.byIds = asyncHandler(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 40);
  res.json({ items: await menu.byIds(ids) });
});

exports.detail = asyncHandler(async (req, res) => {
  const item = await menu.byId(Number(req.params.id) || 0);
  if (!item) throw new AppError('This item does not exist', 404);
  const reviews = await db.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE r.menu_item_id = ? ORDER BY r.updated_at DESC LIMIT 30`, [item.id]);
  const related = (await menu.list({ category: String(item.category_id), limit: 6 })).filter((i) => i.id !== item.id).slice(0, 4);
  res.json({ item, reviews, related });
});

exports.categories = asyncHandler(async (req, res) => {
  const rows = await db.query(
    `SELECT c.id, c.name, c.slug, c.emoji, c.description, (SELECT COUNT(*) FROM menu_items m WHERE m.category_id = c.id) AS item_count
     FROM categories c WHERE c.is_active = 1 ORDER BY c.sort_order, c.id`);
  res.json({ categories: rows });
});

exports.deals = asyncHandler(async (req, res) => {
  const rows = await db.query(
    `SELECT d.id, d.title, d.description, d.discount_percent, d.end_date, m.id AS item_id, m.name, m.emoji, m.image_url, m.price, m.is_veg, m.is_available,
            m.category_id, ROUND(m.price * (1 - d.discount_percent / 100), 0) AS final_price
     FROM deals d JOIN menu_items m ON m.id = d.menu_item_id
     WHERE d.is_active = 1 AND CURDATE() BETWEEN d.start_date AND d.end_date ORDER BY d.discount_percent DESC LIMIT 8`);
  res.json({ deals: rows });
});
