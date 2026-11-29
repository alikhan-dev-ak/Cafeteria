const router = require('express').Router();
router.use('/orders', require('./orders'));
router.use('/admin', require('./admin'));
router.use('/', require('./auth'));
router.use('/', require('./public'));
module.exports = router;
