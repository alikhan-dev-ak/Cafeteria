// Menu queries. Every item is returned with its best active deal applied (final_price).
const db = require('../config/db');
const { placeholders, like, str } = require('../utils/helpers');

const DEAL_JOIN = `LEFT JOIN (
  SELECT ranked_deals.*
  FROM (
    SELECT
      d2.id,
      d2.menu_item_id,
      d2.discount_percent,
      d2.title,
      ROW_NUMBER() OVER (
        PARTITION BY d2.menu_item_id
        ORDER BY d2.discount_percent DESC, d2.id DESC
      ) AS rn
    FROM deals d2
    WHERE d2.is_active = 1
      AND CURDATE() BETWEEN d2.start_date AND d2.end_date
  ) ranked_deals
  WHERE ranked_deals.rn = 1
) d ON d.menu_item_id = m.id`;
 
const ITEM_SELECT = `SELECT m.*, c.name AS category_name, c.slug AS category_slug, c.emoji AS category_emoji,
  d.discount_percent AS deal_percent, d.title AS deal_title,
  ROUND(m.price * (1 - COALESCE(d.discount_percent, 0) / 100), 0) AS final_price
  FROM menu_items m JOIN categories c ON c.id = m.category_id ${DEAL_JOIN}`;

const FINAL = 'ROUND(m.price * (1 - COALESCE(d.discount_percent, 0) / 100), 0)';
const SORTS = {
  popular: 't.sold DESC, t.rating_avg DESC',
  rating: 't.rating_avg DESC, t.rating_count DESC',
  price_asc: 't.final_price ASC',
  price_desc: 't.final_price DESC',
  newest: 't.id DESC',
};

async function list(q = {}) {
  const where = ['c.is_active = 1'];
  const params = [];
  const category = str(q.category);
  if (category) {
    if (/^\d+$/.test(category)) { where.push('m.category_id = ?'); params.push(Number(category)); }
    else { where.push('c.slug = ?'); params.push(category.toLowerCase()); }
  }
  if (str(q.q)) { const l = like(str(q.q)); where.push('(m.name LIKE ? OR m.description LIKE ? OR m.ingredients LIKE ?)'); params.push(l, l, l); }
  if (q.veg === 'veg') where.push('m.is_veg = 1');
  if (q.veg === 'nonveg') where.push('m.is_veg = 0');
  if (q.min !== undefined && q.min !== '' && Number.isFinite(Number(q.min))) { where.push(`${FINAL} >= ?`); params.push(Number(q.min)); }
  if (q.max !== undefined && q.max !== '' && Number.isFinite(Number(q.max))) { where.push(`${FINAL} <= ?`); params.push(Number(q.max)); }
  if (q.rating && Number(q.rating) > 0) { where.push('m.rating_avg >= ?'); params.push(Number(q.rating)); }
  if (q.featured === '1') where.push('m.is_featured = 1');
  const order = SORTS[q.sort] || 't.category_id, t.id';
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 200, 1), 200);
  const sold = "(SELECT COALESCE(SUM(oi.quantity),0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.menu_item_id = m.id AND o.status <> 'cancelled') AS sold";
  const inner = ITEM_SELECT.replace('SELECT m.*,', `SELECT m.*, ${sold},`);
  return db.query(`SELECT t.* FROM (${inner} WHERE ${where.join(' AND ')}) t ORDER BY ${order} LIMIT ${limit}`, params);
}

const byId = (id) => db.one(`${ITEM_SELECT} WHERE m.id = ?`, [id]);
const byIds = (ids) => (ids.length ? db.query(`${ITEM_SELECT} WHERE m.id IN (${placeholders(ids)})`, ids) : []);

module.exports = { ITEM_SELECT, list, byId, byIds };
