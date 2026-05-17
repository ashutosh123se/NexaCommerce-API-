const express = require('express');
const router = express.Router();
const reviewController = require('./review.controller');
const auth = require('../../../middleware/auth');
const { apiLimiter } = require('../../../middleware/rateLimiter');

// AI summarization route - accessed via GET /api/v1/ai/reviews/:productId/summary
router.get('/reviews/:productId/summary', apiLimiter, reviewController.summarizeProductReviews);

// Reviews CRUD routes - accessed via /api/v1/reviews/...
router.post('/:productId', auth, apiLimiter, reviewController.createReview);
router.get('/:productId', apiLimiter, reviewController.getProductReviews);
router.delete('/:id', auth, reviewController.deleteReview);

module.exports = router;
