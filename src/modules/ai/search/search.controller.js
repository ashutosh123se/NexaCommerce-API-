const searchService = require('./search.service');
const ApiResponse = require('../../../utils/ApiResponse');
const asyncHandler = require('../../../utils/asyncHandler');
const ApiError = require('../../../utils/ApiError');

const search = asyncHandler(async (req, res) => {
  const query = req.query.q;
  if (!query) {
    throw new ApiError(400, 'Search query parameter "q" is required');
  }
  
  const results = await searchService.searchProductsSemantically(query);
  res.status(200).json(new ApiResponse(200, results, 'Semantic search results retrieved successfully'));
});

module.exports = {
  search,
};
