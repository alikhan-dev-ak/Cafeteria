// Register / login / password reset.
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const config = require('../config/config');
const db = require('../config/db');
const { sign } = require('../middleware/auth');
const { AppError, asyncHandler } = require('../middleware/errors');

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role, wallet_balance: u.wallet_balance });
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

exports.publicUser = publicUser;

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone } = req.valid;
  if (await db.one('SELECT id FROM users WHERE email = ?', [email])) throw new AppError('An account with this email already exists', 409, { email: 'Email already registered' });
  const hash = await bcrypt.hash(password, 10);
  const id = await db.tx(async ({ q }) => {
    const r = await q('INSERT INTO users (name, email, phone, password_hash) VALUES (?,?,?,?)', [name, email, phone || null, hash]);
    await q('INSERT INTO notifications (user_id, type, title, body) VALUES (?,?,?,?)', [r.insertId, 'system', 'Welcome to Kettle & Crumb', 'Pick a pickup slot, order ahead and skip the queue.']);
    return r.insertId;
  });
  const user = await db.one('SELECT * FROM users WHERE id = ?', [id]);
  res.status(201).json({ token: sign(user), user: publicUser(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.valid;
  const user = await db.one('SELECT * FROM users WHERE email = ?', [email]);
  const ok = user && (await bcrypt.compare(password, user.password_hash));
  if (!ok) throw new AppError('Incorrect email or password', 401);
  if (!user.is_active) throw new AppError('This account has been deactivated. Please contact the cafeteria.', 403);
  res.json({ token: sign(user), user: publicUser(user) });
});

exports.me = asyncHandler(async (req, res) => res.json({ user: publicUser(req.user) }));

// No e-mail server is bundled, so the reset link is printed to the server console (and returned in development).
exports.forgot = asyncHandler(async (req, res) => {
  const { email } = req.valid;
  const user = await db.one('SELECT id FROM users WHERE email = ? AND is_active = 1', [email]);
  const out = { message: 'If that email is registered, a password reset link has been created.' };
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await db.query('UPDATE users SET reset_token_hash = ?, reset_expires = NOW() + INTERVAL 1 HOUR WHERE id = ?', [sha256(token), user.id]);
    const link = `${req.protocol}://${req.get('host')}/reset-password.html?token=${token}`;
    console.log(`[password reset] ${email}: ${link}`);
    if (config.env !== 'production') out.dev_reset_link = link;
  }
  res.json(out);
});

exports.reset = asyncHandler(async (req, res) => {
  const { token, password } = req.valid;
  const user = await db.one('SELECT id FROM users WHERE reset_token_hash = ? AND reset_expires > NOW()', [sha256(token)]);
  if (!user) throw new AppError('This reset link is invalid or has expired. Request a new one.', 400);
  await db.query('UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_expires = NULL WHERE id = ?', [await bcrypt.hash(password, 10), user.id]);
  res.json({ message: 'Password updated. You can sign in now.' });
});
