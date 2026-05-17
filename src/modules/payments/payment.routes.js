const express = require('express');
const router = express.Router();
const paymentController = require('./payment.controller');
const auth = require('../../middleware/auth');
const allowRoles = require('../../middleware/rbac');

// Webhook endpoint: raw parser, public, no rate-limiting, no auth
router.post('/webhook', express.raw({ type: 'application/json' }), paymentController.webhook);

router.post('/create-order', auth, paymentController.createOrder);
router.post('/verify', auth, paymentController.verify);
router.post('/refund/:paymentId', auth, allowRoles('admin'), paymentController.refund);

module.exports = router;
