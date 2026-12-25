// Menu queries. Every item is returned with its best active deal applied (final_price).
const db = require('../config/db');
const { placeholders, like, str } = require('../utils/helpers');

// Best active deal per item. TiDB / some MySQL versions do not allow a subquery inside a JOIN ... ON,
// so the deal is joined as a grouped derived table and the title is read with a scalar subquery.
const DEAL_JOIN = `LEFT JOIN (
  SELECT menu_item_id, MAX(discount_percent) AS discount_percent
  FROM deals
  WHERE is_active = 1 AND CURDATE() BETWEEN start_date AND end_date
  GROUP BY menu_item_id) d ON d.menu_item_id = m.id`;
const DEAL_TITLE = `(SELECT d2.title FROM deals d2
  WHERE d2.menu_item_id = m.id AND d2.is_active = 1 AND CURDATE() BETWEEN d2.start_date AND d2.end_date
  ORDER BY d2.discount_percent DESC, d2.id DESC LIMIT 1)`;

const ITEM_SELECT = `SELECT m.*, c.name AS category_name, c.slug AS category_slug, c.emoji AS category_emoji,
  d.discount_percent AS deal_percent, ${DEAL_TITLE} AS deal_title,
  ROUND(m.price * (1 - COALESCE(d.discount_percent, 0) / 100), 0) AS final_price
  FROM menu_items m JOIN categories c ON c.id = m.category_id ${DEAL_JOIN}`;

const FINAL = 'ROUND(m.price * (1 - COALESCE(d.discount_percent, 0) / 100), 0)';
// Sort keys refer to the column aliases of the query below (no derived table, so MySQL has less to go wrong).
const SORTS = {
  popular: 'sold DESC, m.rating_avg DESC',
  rating: 'm.rating_avg DESC, m.rating_count DESC',
  price_asc: 'final_price ASC',
  price_desc: 'final_price DESC',
  newest: 'm.id DESC',
};
const SOLD = "(SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE oi.menu_item_id = m.id AND o.status <> 'cancelled') AS sold";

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
  const order = SORTS[q.sort] || 'm.category_id, m.id';
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 200, 1), 200);
  const sql = ITEM_SELECT.replace('SELECT m.*,', `SELECT m.*, ${SOLD},`)
    + ` WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit}`;
  return db.query(sql, params);
}

const byId = (id) => db.one(`${ITEM_SELECT} WHERE m.id = ?`, [id]);
const byIds = (ids) => (ids.length ? db.query(`${ITEM_SELECT} WHERE m.id IN (${placeholders(ids)})`, ids) : []);

module.exports = { ITEM_SELECT, list, byId, byIds };
