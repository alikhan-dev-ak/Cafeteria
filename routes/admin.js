// /api/admin/*  – staff can manage stock & see the menu; everything else is admin-only.
const router = require('express').Router();
const { validate } = require('../middleware/validate');
const { sanitizeBody } = require('../middleware/sanitize');
const { authRequired, requireRole } = require('../middleware/auth');
const upload = require('../middleware/upload');
const a = require('../controllers/adminController');

router.use(authRequired);
router.get('/menu', requireRole('staff', 'admin'), a.menuList);
router.patch('/menu/:id/stock', requireRole('staff', 'admin'), validate({ is_available: { type: 'boolean', required: true } }), a.menuStock);

router.use(requireRole('admin'));

const itemSchema = validate({
  category_id: { type: 'int', required: true, min: 1, label: 'Category' }, name: { type: 'string', required: true, min: 2, max: 120, label: 'Name' },
  description: { type: 'string', max: 1000, nullable: true }, ingredients: { type: 'string', max: 1000, nullable: true },
  price: { type: 'number', required: true, min: 0.01, max: 999, label: 'Price' }, emoji: { type: 'string', max: 8, default: '🍽️' },
  is_veg: { type: 'boolean', default: 1 }, is_available: { type: 'boolean', default: 1 }, is_featured: { type: 'boolean', default: 0 },
  prep_minutes: { type: 'int', min: 1, max: 120, default: 5, label: 'Prep time' }, calories: { type: 'int', min: 0, max: 5000, nullable: true, label: 'Calories' },
});
router.post('/menu', upload.single('image'), sanitizeBody, itemSchema, a.menuCreate);
router.put('/menu/:id', upload.single('image'), sanitizeBody, itemSchema, a.menuUpdate);
router.delete('/menu/:id', a.menuDelete);

const catSchema = validate({
  name: { type: 'string', required: true, min: 2, max: 60, label: 'Name' }, emoji: { type: 'string', max: 8, default: '🍽️' },
  description: { type: 'string', max: 255, nullable: true }, sort_order: { type: 'int', default: 0, min: 0, max: 999 }, is_active: { type: 'boolean', default: 1 },
});
router.get('/categories', a.categoryList);
router.post('/categories', catSchema, a.categoryCreate);
router.put('/categories/:id', catSchema, a.categoryUpdate);
router.delete('/categories/:id', a.categoryDelete);

const dealSchema = validate({
  title: { type: 'string', required: true, min: 2, max: 120, label: 'Title' }, description: { type: 'string', max: 255, nullable: true },
  menu_item_id: { type: 'int', required: true, min: 1, label: 'Menu item' }, discount_percent: { type: 'int', required: true, min: 1, max: 90, label: 'Discount' },
  start_date: { type: 'date', required: true, label: 'Start date' }, end_date: { type: 'date', required: true, label: 'End date' }, is_active: { type: 'boolean', default: 1 },
});
router.get('/deals', a.dealList);
router.post('/deals', dealSchema, a.dealSave);
router.put('/deals/:id', dealSchema, a.dealSave);
router.delete('/deals/:id', a.dealDelete);

router.get('/slots', a.slotList);
router.put('/slots/bulk', validate({ date: { type: 'date', required: true }, capacity: { type: 'int', required: true, min: 1, max: 200, label: 'Capacity' } }), a.slotBulk);
router.put('/slots/:id', validate({ capacity: { type: 'int', required: true, min: 1, max: 200, label: 'Capacity' } }), a.slotUpdate);

router.get('/users', a.userList);
router.put('/users/:id', validate({ role: { type: 'enum', values: ['customer', 'staff', 'admin'], required: true }, is_active: { type: 'boolean', required: true } }), a.userUpdate);
router.delete('/users/:id', a.userDelete);

router.get('/messages', a.messageList);
router.put('/messages/:id/read', validate({ is_read: { type: 'boolean', required: true } }), a.messageRead);
router.delete('/messages/:id', a.messageDelete);
router.get('/reviews', a.reviewList);
router.delete('/reviews/:id', a.reviewDelete);

router.get('/stats', a.stats);
router.get('/report', a.report);

module.exports = router;
