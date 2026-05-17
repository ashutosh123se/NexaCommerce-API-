const descriptionService = require('./description.service');
const ApiResponse = require('../../../utils/ApiResponse');
const asyncHandler = require('../../../utils/asyncHandler');

const generateDescription = asyncHandler(async (req, res) => {
  const { specs, tone } = req.body;
  const result = await descriptionService.generateDescription({ specs, tone });
  res.status(200).json(new ApiResponse(200, result, 'Product description generated successfully'));
});

module.exports = {
  generateDescription,
};
