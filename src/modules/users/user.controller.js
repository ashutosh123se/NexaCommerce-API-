const userService = require('./user.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');

const getAllUsers = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  
  const { users, meta } = await userService.getAllUsers(page, limit);
  res.status(200).json(new ApiResponse(200, users, 'Users retrieved successfully', meta));
});

const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const user = await userService.getUserById(id);
  res.status(200).json(new ApiResponse(200, user, 'User retrieved successfully'));
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;
  const user = await userService.updateUserRole(id, role);
  res.status(200).json(new ApiResponse(200, user, 'User role updated successfully'));
});

const softDeleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  await userService.softDeleteUser(id);
  res.status(200).json(new ApiResponse(200, null, 'User soft-deleted successfully'));
});

module.exports = {
  getAllUsers,
  getUserById,
  updateUserRole,
  softDeleteUser,
};
