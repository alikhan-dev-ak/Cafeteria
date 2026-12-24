// /api/orders/*
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { validate } = require('../middleware/validate');
const { authRequired, optionalAuth, requireRole } = require('../middleware/auth');
const ctrl = require('../controllers/orderController');

const placeLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 25, standardHeaders: true, legacyHeaders: false, message: { message: 'Too many orders in a short time. Please wait a few minutes.' } });
const staff = [authRequired, requireRole('staff', 'admin')];

router.post('/quote', optionalAuth, ctrl.quote);
router.post('/', authRequired, placeLimit, validate({
  table_id: { type: 'int', required: true, min: 1, label: 'Table' },
  payment_method: { type: 'enum', values: ['cash', 'card', 'jazzcash', 'easypaisa'], required: true, label: 'Payment method' },
  payment_channel: { type: 'enum', values: ['bank_transfer', 'easypaisa', 'jazzcash'], label: 'Payment option' },
  payer_number: { type: 'string', max: 20, label: 'Mobile number' },
  transaction_id: { type: 'string', max: 40, label: 'Transaction ID' },
  notes: { type: 'string', max: 255 },
}), ctrl.create);
router.get('/mine', authRequired, ctrl.mine);

// staff
router.get('/', ...staff, ctrl.staffList);
router.get('/pickup/:code', ...staff, ctrl.pickupLookup);
router.post('/pickup', ...staff, validate({ code: { type: 'string', required: true, max: 40, label: 'Pickup code' } }), ctrl.pickupConfirm);
router.patch('/:id/status', ...staff, validate({ status: { type: 'enum', values: ['pending', 'preparing', 'ready', 'completed', 'cancelled'], required: true } }), ctrl.setStatus);

router.get('/:id', authRequired, ctrl.detail);
router.post('/:id/cancel', authRequired, ctrl.cancel);
router.get('/:id/reorder', authRequired, ctrl.reorder);

module.exports = router;
