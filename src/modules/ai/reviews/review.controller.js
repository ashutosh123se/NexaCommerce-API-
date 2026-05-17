const reviewService = require('./review.service');
const ApiResponse = require('../../../utils/ApiResponse');
const asyncHandler = require('../../../utils/asyncHandler');
const ApiError = require('../../../utils/ApiError');

const createReview = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { productId } = req.params;
  const { rating, comment } = req.body;
  
  if (rating === undefined || !comment) {
    throw new ApiError(400, 'rating and comment are required');
  }
  
  const review = await reviewService.createReview(userId, productId, { rating: parseInt(rating, 10), comment });
  res.status(201).json(new ApiResponse(201, review, 'Review posted successfully'));
});

const getProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const reviews = await reviewService.getProductReviews(productId);
  res.status(200).json(new ApiResponse(200, reviews, 'Product reviews fetched successfully'));
});

const deleteReview = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { id } = req.params;
  
  await reviewService.deleteReview(id, userId);
  res.status(200).json(new ApiResponse(200, null, 'Review deleted successfully'));
});

const summarizeProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const summary = await reviewService.summarizeProductReviews(productId);
  res.status(200).json(new ApiResponse(200, summary, 'Review summary retrieved successfully'));
});

module.exports = {
  createReview,
  getProductReviews,
  deleteReview,
  summarizeProductReviews,
};
