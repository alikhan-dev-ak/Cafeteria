// Menu, deals, tables, payment info, reviews, favorites, contact.
const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { validate } = require('../middleware/validate');
const { authRequired, optionalAuth } = require('../middleware/auth');
const menu = require('../controllers/menuController');
const social = require('../controllers/socialController');
const orders = require('../controllers/orderController');

const contactLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { message: 'You have sent several messages already. Please try again later.' } });

router.get('/menu', menu.list);
router.get('/menu/by-ids', menu.byIds);
router.get('/menu/:id', menu.detail);
router.post('/menu/:id/reviews', authRequired, validate({ rating: { type: 'int', required: true, min: 1, max: 5, label: 'Rating' }, comment: { type: 'string', max: 500 } }), social.addReview);
router.get('/categories', menu.categories);
router.get('/deals', menu.deals);
router.get('/tables', orders.tables);
router.get('/payment-info', orders.paymentInfo);
router.get('/reviews/featured', social.featuredReviews);
router.get('/stats/public', social.publicStats);

router.get('/favorites', authRequired, social.listFavorites);
router.post('/favorites/:id', authRequired, social.toggleFavorite);

router.post('/contact', contactLimit, optionalAuth, validate({
  name: { type: 'string', required: true, min: 2, max: 80, label: 'Name' }, email: { type: 'email', required: true },
  subject: { type: 'string', required: true, min: 3, max: 120, label: 'Subject' }, message: { type: 'string', required: true, min: 10, max: 2000, label: 'Message' },
}), social.contact);

module.exports = router;
