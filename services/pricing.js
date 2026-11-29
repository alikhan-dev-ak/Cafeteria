// Single source of truth for cart pricing. The browser only SENDS item ids/quantities;
// prices, deals, combo discount and tax are always recomputed here.
const db = require('../config/db');
const config = require('../config/config');
const { AppError } = require('../middleware/errors');
const { round2, placeholders } = require('../utils/helpers');
const { ITEM_SELECT } = require('../models/menuModel');

const direct = { q: db.query, one: db.one };

/**
 * @param ex  { q, one } executor – pass the transaction's executor when placing an order
 * @param opts { items:[{id,qty,combo}] }
 */
async function price(ex = direct, { items }) {
  const wanted = new Map();
  for (const it of Array.isArray(items) ? items : []) {
    const id = Number(it.id);
    const qty = Number(it.qty);
    if (!Number.isInteger(id) || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new AppError('One of the items in your cart is invalid', 400);
    const w = wanted.get(id) || { qty: 0, combo: false };
    w.qty += qty; w.combo = w.combo || !!it.combo;
    if (w.qty > 20) throw new AppError('You can order at most 20 of the same item', 400);
    wanted.set(id, w);
  }
  if (!wanted.size) throw new AppError('Your cart is empty', 400);
  if (wanted.size > 30) throw new AppError('Too many different items in one order', 400);

  const ids = [...wanted.keys()];
  const rows = await ex.q(`${ITEM_SELECT} WHERE m.id IN (${placeholders(ids)}) AND c.is_active = 1`, ids);
  if (rows.length !== ids.length) throw new AppError('One of the items is no longer on the menu', 400);

  const lines = rows.map((r) => {
    const w = wanted.get(r.id);
    if (!r.is_available) throw new AppError(`${r.name} is sold out right now`, 409);
    return {
      menu_item_id: r.id, name: r.name, emoji: r.emoji, image_url: r.image_url, category_id: r.category_id,
      unit_price: r.final_price, list_price: r.price, quantity: w.qty, line_total: round2(r.final_price * w.qty),
      combo: w.combo, prep_minutes: r.prep_minutes,
    };
  });
  const subtotal = round2(lines.reduce((s, l) => s + l.line_total, 0));

  // Build-your-own combo: flagged items must cover at least 3 different categories.
  const comboLines = lines.filter((l) => l.combo);
  const comboApplied = new Set(comboLines.map((l) => l.category_id)).size >= 3;
  if (!comboApplied) lines.forEach((l) => { l.combo = false; });
  const comboDiscount = comboApplied ? Math.round(comboLines.reduce((s, l) => s + l.line_total, 0) * config.cafe.comboDiscountPercent / 100) : 0;
  const afterCombo = round2(subtotal - comboDiscount);

  // Amounts are whole rupees (PKR has no everyday paisa), so the tax is rounded to the nearest rupee.
  const tax = Math.round(afterCombo * config.cafe.taxRate);
  const total = round2(afterCombo + tax);

  return {
    lines, subtotal, comboApplied, comboDiscount, comboPercent: config.cafe.comboDiscountPercent,
    taxRate: config.cafe.taxRate, tax, total,
    prepMinutes: Math.max(...lines.map((l) => l.prep_minutes)),
  };
}

module.exports = { price };
