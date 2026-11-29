// /api/auth/*  and  /api/me/*
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { validate } = require('../middleware/validate');
const { authRequired } = require('../middleware/auth');
const auth = require('../controllers/authController');
const user = require('../controllers/userController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many attempts. Please wait a few minutes and try again.' } });
const name = { type: 'string', required: true, min: 2, max: 80, label: 'Name' };
const phone = { type: 'string', max: 20, pattern: /^[0-9+()\-\s]*$/, patternMessage: 'Phone can only contain digits, spaces, + ( ) -' };

router.post('/auth/register', limiter, validate({ name, email: { type: 'email', required: true }, password: { type: 'password', required: true }, phone }), auth.register);
router.post('/auth/login', limiter, validate({ email: { type: 'email', required: true }, password: { type: 'string', required: true, label: 'Password' } }), auth.login);
router.post('/auth/forgot', limiter, validate({ email: { type: 'email', required: true } }), auth.forgot);
router.post('/auth/reset', limiter, validate({ token: { type: 'string', required: true, min: 20, max: 100 }, password: { type: 'password', required: true } }), auth.reset);
router.get('/auth/me', authRequired, auth.me);

router.use('/me', authRequired);
router.put('/me', validate({ name, phone }), user.updateProfile);
router.put('/me/password', limiter, validate({ current_password: { type: 'string', required: true, label: 'Current password' }, new_password: { type: 'password', required: true } }), user.changePassword);
router.post('/me/wallet/topup', validate({ amount: { type: 'number', required: true, min: 100, max: 50000, label: 'Amount' } }), user.topUp);
router.get('/me/notifications', user.notifications);
router.post('/me/notifications/read', user.readNotifications);

module.exports = router;
