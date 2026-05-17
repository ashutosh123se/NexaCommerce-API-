const { z } = require('zod');

const createProductSchema = z.object({
  name: z.string().min(1, 'Product name is required').max(255, 'Product name cannot exceed 255 characters'),
  description: z.string().optional().default(''),
  price: z.number().min(0, 'Price must be greater than or equal to 0'),
  category: z.string().min(1, 'Category is required').max(100, 'Category cannot exceed 100 characters'),
  images: z.array(z.string().url('Each image must be a valid URL')).optional().default([]),
});

const updateProductSchema = z.object({
  name: z.string().min(1, 'Product name is required').max(255, 'Product name cannot exceed 255 characters').optional(),
  description: z.string().optional(),
  price: z.number().min(0, 'Price must be greater than or equal to 0').optional(),
  category: z.string().min(1, 'Category is required').max(100, 'Category cannot exceed 100 characters').optional(),
  images: z.array(z.string().url('Each image must be a valid URL')).optional(),
  is_active: z.boolean().optional(),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
};
