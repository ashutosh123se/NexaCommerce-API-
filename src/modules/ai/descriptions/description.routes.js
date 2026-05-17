const express = require('express');
const router = express.Router();
const descriptionController = require('./description.controller');
const auth = require('../../../middleware/auth');
const allowRoles = require('../../../middleware/rbac');
const rateLimit = require('express-rate-limit');

const descriptionLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: {
    success: false,
    message: 'Rate limit exceeded: You can only generate 5 product descriptions per minute.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/generate-description',
  auth,
  allowRoles('seller', 'admin'),
  descriptionLimiter,
  descriptionController.generateDescription
);

module.exports = router;
