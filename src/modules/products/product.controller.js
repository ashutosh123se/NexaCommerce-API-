const productService = require('./product.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');

const createProduct = asyncHandler(async (req, res) => {
  const sellerId = req.user.id;
  const product = await productService.createProduct(sellerId, req.body);
  res.status(201).json(new ApiResponse(201, product, 'Product created successfully'));
});

const getProducts = asyncHandler(async (req, res) => {
  const { page, limit, category, search, minPrice, maxPrice } = req.query;
  const result = await productService.getProducts({
    page: parseInt(page, 10) || 1,
    limit: parseInt(limit, 10) || 10,
    category,
    search,
    minPrice,
    maxPrice,
  });
  
  res.status(200).json(new ApiResponse(200, result.products, 'Products fetched successfully', result.meta));
});

const getProductById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const product = await productService.getProductById(id);
  res.status(200).json(new ApiResponse(200, product, 'Product retrieved successfully'));
});

const updateProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const sellerId = req.user.id;
  const userRole = req.user.role;
  
  const product = await productService.updateProduct(id, sellerId, userRole, req.body);
  res.status(200).json(new ApiResponse(200, product, 'Product updated successfully'));
});

const deleteProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const sellerId = req.user.id;
  const userRole = req.user.role;
  
  await productService.deleteProduct(id, sellerId, userRole);
  res.status(200).json(new ApiResponse(200, null, 'Product deleted successfully'));
});

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
