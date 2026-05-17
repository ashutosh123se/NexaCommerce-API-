const { z } = require('zod');

const createOrderSchema = z.object({
  shipping_address: z.object({
    street: z.string().min(1, 'Street address is required'),
    city: z.string().min(1, 'City is required'),
    state: z.string().min(1, 'State is required'),
    zip: z.string().min(1, 'Zip/postal code is required'),
    country: z.string().min(1, 'Country is required'),
  }),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refunded'], {
    errorMap: () => ({ message: "Status must be: 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', or 'refunded'" }),
  }),
});

module.exports = {
  createOrderSchema,
  updateOrderStatusSchema,
};
