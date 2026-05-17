const express = require('express');
const router = express.Router();
const userController = require('./user.controller');
const auth = require('../../middleware/auth');
const allowRoles = require('../../middleware/rbac');
const validate = require('../../middleware/validate');
const { updateRoleSchema } = require('./user.schema');

router.use(auth, allowRoles('admin'));

router.get('/', userController.getAllUsers);
router.get('/:id', userController.getUserById);
router.patch('/:id/role', validate(updateRoleSchema), userController.updateUserRole);
router.delete('/:id', userController.softDeleteUser);

module.exports = router;
