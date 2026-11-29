// Central configuration – every value can be overridden from the .env file.
require('dotenv').config();

const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const config = {
  env: process.env.NODE_ENV || 'development',
  port: num(process.env.PORT, 3000),
  trustProxy: process.env.TRUST_PROXY === '1',
  clientOrigins: (process.env.CLIENT_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpires: process.env.JWT_EXPIRES_IN || '7d',
db: {
  host: process.env.DB_HOST || '127.0.0.1',
  port: num(process.env.DB_PORT, 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'cafeteria_db',
  ssl: process.env.DB_SSL === 'true'
    ? { minVersion: 'TLSv1.2' }
    : undefined,
},
  cafe: {
    openHour: num(process.env.OPEN_HOUR, 8),
    closeHour: num(process.env.CLOSE_HOUR, 20),
    slotMinutes: num(process.env.SLOT_MINUTES, 15),
    slotCapacity: num(process.env.SLOT_CAPACITY, 8),
    leadMinutes: num(process.env.SLOT_LEAD_MINUTES, 10),
    taxRate: num(process.env.TAX_RATE, 0.05),
    comboDiscountPercent: num(process.env.COMBO_DISCOUNT_PERCENT, 15),
    prepMinutesPerOrder: num(process.env.PREP_MINUTES_PER_ORDER, 3),
  },
};

if (config.env === 'production' && (config.jwtSecret.length < 32 || config.jwtSecret.startsWith('dev-only'))) {
  throw new Error('JWT_SECRET must be a random string of at least 32 characters in production.');
}

module.exports = config;
