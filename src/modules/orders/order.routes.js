const express = require('express');
const router = express.Router();
const orderController = require('./order.controller');
const auth = require('../../middleware/auth');
const allowRoles = require('../../middleware/rbac');
const validate = require('../../middleware/validate');
const { createOrderSchema, updateOrderStatusSchema } = require('./order.schema');

router.use(auth);

router.post('/', validate(createOrderSchema), orderController.createOrder);
router.get('/', orderController.getUserOrders);
router.get('/all', allowRoles('admin'), orderController.getAllOrdersAdmin);
router.get('/:id', orderController.getOrderById);
router.patch('/:id/status', allowRoles('admin'), validate(updateOrderStatusSchema), orderController.updateOrderStatus);
router.post('/:id/cancel', orderController.cancelOrder);

module.exports = router;
