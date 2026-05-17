const express = require('express');
const router = express.Router();
const recommendationController = require('./recommendation.controller');
const auth = require('../../../middleware/auth');
const { apiLimiter } = require('../../../middleware/rateLimiter');

router.get('/recommendations', auth, apiLimiter, recommendationController.getRecommendations);

module.exports = router;
