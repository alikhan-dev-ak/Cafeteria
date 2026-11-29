// Pickup time-slot helpers. Slots are generated lazily per date from the OPEN/CLOSE hours in .env.
const db = require('../config/db');
const config = require('../config/config');
const { AppError } = require('../middleware/errors');
const { pad, ymd, addDays, fmt12, timeToMinutes } = require('../utils/helpers');

const MAX_DAYS_AHEAD = 3;
const toTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}:00`;

function assertDateAllowed(date) {
  const today = ymd();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || date < today || date > addDays(today, MAX_DAYS_AHEAD)) {
    throw new AppError(`Choose a pickup date between today and ${MAX_DAYS_AHEAD} days from now`, 400);
  }
}

async function ensureSlots(date) {
  const row = await db.one('SELECT COUNT(*) AS c FROM time_slots WHERE slot_date = ?', [date]);
  if (row.c > 0) return;
  const { openHour, closeHour, slotMinutes, slotCapacity } = config.cafe;
  const rows = [];
  for (let m = openHour * 60; m + slotMinutes <= closeHour * 60; m += slotMinutes) rows.push([date, toTime(m), toTime(m + slotMinutes), slotCapacity]);
  await db.query(`INSERT IGNORE INTO time_slots (slot_date, start_time, end_time, capacity) VALUES ${rows.map(() => '(?,?,?,?)').join(',')}`, rows.flat());
}

/** A slot is locked when it starts sooner than SLOT_LEAD_MINUTES from now (today only). */
function isLocked(slot) {
  if (slot.slot_date !== ymd()) return slot.slot_date < ymd();
  const now = new Date();
  return timeToMinutes(slot.start_time) - (now.getHours() * 60 + now.getMinutes()) < config.cafe.leadMinutes;
}

const decorate = (s) => ({
  id: s.id, date: s.slot_date, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5),
  label: `${fmt12(s.start_time)} – ${fmt12(s.end_time)}`, capacity: s.capacity, booked: s.booked,
  available: Math.max(0, s.capacity - s.booked), locked: isLocked(s),
});

async function listSlots(date) {
  assertDateAllowed(date);
  await ensureSlots(date);
  const rows = await db.query('SELECT * FROM time_slots WHERE slot_date = ? ORDER BY start_time', [date]);
  return rows.map(decorate);
}

module.exports = { ensureSlots, listSlots, isLocked, assertDateAllowed, decorate, MAX_DAYS_AHEAD };
