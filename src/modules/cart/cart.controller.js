const cartService = require('./cart.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const getCart = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const cartData = await cartService.getCart(userId);
  res.status(200).json(new ApiResponse(200, cartData, 'Cart retrieved successfully'));
});

const addToCart = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { productId, quantity } = req.body;
  
  if (!productId || quantity === undefined) {
    throw new ApiError(400, 'productId and quantity are required');
  }
  
  const cartItem = await cartService.addToCart(userId, { productId, quantity: parseInt(quantity, 10) });
  res.status(200).json(new ApiResponse(200, cartItem, 'Item added to cart successfully'));
});

const updateCartQuantity = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { productId, quantity } = req.body;
  
  if (!productId || quantity === undefined) {
    throw new ApiError(400, 'productId and quantity are required');
  }
  
  const cartItem = await cartService.updateCartQuantity(userId, { productId, quantity: parseInt(quantity, 10) });
  res.status(200).json(new ApiResponse(200, cartItem, 'Cart quantity updated successfully'));
});

const removeFromCart = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { productId } = req.params;
  
  await cartService.removeFromCart(userId, productId);
  res.status(200).json(new ApiResponse(200, null, 'Item removed from cart successfully'));
});

const clearCart = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  await cartService.clearCart(userId);
  res.status(200).json(new ApiResponse(200, null, 'Cart cleared successfully'));
});

module.exports = {
  getCart,
  addToCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
};
