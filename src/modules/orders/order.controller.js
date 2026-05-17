const orderService = require('./order.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const createOrder = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { shipping_address } = req.body;
  
  const result = await orderService.createOrder(userId, shipping_address);
  res.status(201).json(new ApiResponse(201, result, 'Order placed successfully'));
});

const getUserOrders = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  
  const result = await orderService.getUserOrders(userId, page, limit);
  res.status(200).json(new ApiResponse(200, result.orders, 'User orders retrieved successfully', result.meta));
});

const getAllOrdersAdmin = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const { status } = req.query;
  
  const result = await orderService.getAllOrdersAdmin({ page, limit, status });
  res.status(200).json(new ApiResponse(200, result.orders, 'All orders retrieved successfully', result.meta));
});

const getOrderById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;
  
  const result = await orderService.getOrderById(id, userId, userRole);
  res.status(200).json(new ApiResponse(200, result, 'Order retrieved successfully'));
});

const updateOrderStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  
  if (!status) {
    throw new ApiError(400, 'Status is required');
  }
  
  const order = await orderService.updateOrderStatus(id, status);
  res.status(200).json(new ApiResponse(200, order, 'Order status updated successfully'));
});

const cancelOrder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;
  
  const order = await orderService.cancelOrder(id, userId, userRole);
  res.status(200).json(new ApiResponse(200, order, 'Order cancelled successfully'));
});

module.exports = {
  createOrder,
  getUserOrders,
  getAllOrdersAdmin,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
};
