const recommendationService = require('./recommendation.service');
const ApiResponse = require('../../../utils/ApiResponse');
const asyncHandler = require('../../../utils/asyncHandler');

const getRecommendations = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const recommendations = await recommendationService.getUserRecommendations(userId);
  res.status(200).json(new ApiResponse(200, recommendations, 'AI recommendations fetched successfully'));
});

module.exports = {
  getRecommendations,
};
