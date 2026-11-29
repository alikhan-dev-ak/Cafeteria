// JWT authentication + role based access control (customer / staff / admin).
const jwt = require('jsonwebtoken');
const config = require('../config/config');
const db = require('../config/db');
const { AppError, asyncHandler } = require('./errors');

const sign = (user) => jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpires });

/** Verify a token and load the (still active) user from the database. */
async function loadUser(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  const user = await db.one('SELECT id, name, email, phone, role, wallet_balance, is_active FROM users WHERE id = ?', [payload.id]);
  if (!user || !user.is_active) throw new AppError('Your account is not active', 401);
  return user;
}

const bearer = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

const authRequired = asyncHandler(async (req, res, next) => {
  const token = bearer(req);
  if (!token) throw new AppError('Please sign in to continue', 401);
  req.user = await loadUser(token);
  next();
});

const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = bearer(req);
  if (token) { try { req.user = await loadUser(token); } catch (e) { /* treat as guest */ } }
  next();
});

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) return next(new AppError('You do not have permission to do that', 403));
  return next();
};

module.exports = { sign, loadUser, authRequired, optionalAuth, requireRole };
