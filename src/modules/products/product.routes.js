const express = require('express');
const router = express.Router();
const productController = require('./product.controller');
const auth = require('../../middleware/auth');
const allowRoles = require('../../middleware/rbac');
const validate = require('../../middleware/validate');
const { createProductSchema, updateProductSchema } = require('./product.schema');

router.get('/', productController.getProducts);
router.get('/:id', productController.getProductById);

router.post('/', auth, allowRoles('seller', 'admin'), validate(createProductSchema), productController.createProduct);
router.patch('/:id', auth, allowRoles('seller', 'admin'), validate(updateProductSchema), productController.updateProduct);
router.delete('/:id', auth, allowRoles('seller', 'admin'), productController.deleteProduct);

module.exports = router;
