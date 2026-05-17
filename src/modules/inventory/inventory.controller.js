const inventoryService = require('./inventory.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const getAvailableQuantity = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const quantityInfo = await inventoryService.getAvailableQuantity(productId);
  res.status(200).json(new ApiResponse(200, quantityInfo, 'Product available quantity retrieved successfully'));
});

const setStockQuantity = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { quantity } = req.body;
  if (quantity === undefined || quantity === null) {
    throw new ApiError(400, 'Quantity is required');
  }
  const stock = await inventoryService.setStockQuantity(productId, parseInt(quantity, 10));
  res.status(200).json(new ApiResponse(200, stock, 'Product stock updated successfully'));
});

const lockStock = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { amount } = req.body;
  if (!amount) {
    throw new ApiError(400, 'Lock amount is required');
  }
  const stock = await inventoryService.lockStock(productId, parseInt(amount, 10));
  res.status(200).json(new ApiResponse(200, stock, 'Product stock locked successfully'));
});

const unlockStock = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { amount } = req.body;
  if (!amount) {
    throw new ApiError(400, 'Unlock amount is required');
  }
  const stock = await inventoryService.unlockStock(productId, parseInt(amount, 10));
  res.status(200).json(new ApiResponse(200, stock, 'Product stock unlocked successfully'));
});

module.exports = {
  getAvailableQuantity,
  setStockQuantity,
  lockStock,
  unlockStock,
};
