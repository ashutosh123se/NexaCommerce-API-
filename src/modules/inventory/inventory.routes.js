const express = require('express');
const router = express.Router();
const inventoryController = require('./inventory.controller');
const auth = require('../../middleware/auth');
const allowRoles = require('../../middleware/rbac');

router.use(auth);

router.get('/:productId', inventoryController.getAvailableQuantity);
router.patch('/:productId', allowRoles('seller', 'admin'), inventoryController.setStockQuantity);
router.post('/:productId/lock', inventoryController.lockStock);
router.post('/:productId/unlock', inventoryController.unlockStock);

module.exports = router;
