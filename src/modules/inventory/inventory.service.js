const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { invalidateByPattern } = require('../../utils/cache');

const getAvailableQuantity = async (productId) => {
  const query = `
    SELECT product_id, quantity, locked_quantity, (quantity - locked_quantity) as available_quantity
    FROM inventory
    WHERE product_id = $1
  `;
  const { rows } = await db.query(query, [productId]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Inventory not found for this product');
  }
  return rows[0];
};

const setStockQuantity = async (productId, quantity) => {
  if (quantity < 0) {
    throw new ApiError(400, 'Stock quantity cannot be negative');
  }
  
  const checkProduct = await db.query('SELECT id FROM products WHERE id = $1 AND is_active = true', [productId]);
  if (checkProduct.rows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }
  
  const query = `
    INSERT INTO inventory (product_id, quantity, locked_quantity, updated_at)
    VALUES ($1, $2, 0, NOW())
    ON CONFLICT (product_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()
    RETURNING *
  `;
  const { rows } = await db.query(query, [productId, quantity]);
  
  await invalidateByPattern(`products:id:${productId}`);
  await invalidateByPattern('products:list:*');
  
  return rows[0];
};

const lockStock = async (productId, amount) => {
  if (amount <= 0) {
    throw new ApiError(400, 'Lock amount must be positive');
  }
  
  const query = `
    UPDATE inventory
    SET locked_quantity = locked_quantity + $1, updated_at = NOW()
    WHERE product_id = $2
    AND (quantity - locked_quantity) >= $1
    RETURNING *
  `;
  
  const { rows } = await db.query(query, [amount, productId]);
  
  if (rows.length === 0) {
    throw new ApiError(409, 'Insufficient stock');
  }
  
  await invalidateByPattern(`products:id:${productId}`);
  await invalidateByPattern('products:list:*');
  
  return rows[0];
};

const unlockStock = async (productId, amount) => {
  if (amount <= 0) {
    throw new ApiError(400, 'Unlock amount must be positive');
  }
  
  const query = `
    UPDATE inventory
    SET locked_quantity = GREATEST(locked_quantity - $1, 0), updated_at = NOW()
    WHERE product_id = $2
    RETURNING *
  `;
  
  const { rows } = await db.query(query, [amount, productId]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Inventory not found for this product');
  }
  
  await invalidateByPattern(`products:id:${productId}`);
  await invalidateByPattern('products:list:*');
  
  return rows[0];
};

const deductStock = async (productId, amount) => {
  if (amount <= 0) {
    throw new ApiError(400, 'Deduct amount must be positive');
  }
  
  const query = `
    UPDATE inventory
    SET quantity = quantity - $1, locked_quantity = GREATEST(locked_quantity - $1, 0), updated_at = NOW()
    WHERE product_id = $2
    RETURNING *
  `;
  
  const { rows } = await db.query(query, [amount, productId]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Inventory not found for this product');
  }
  
  await invalidateByPattern(`products:id:${productId}`);
  await invalidateByPattern('products:list:*');
  
  return rows[0];
};

module.exports = {
  getAvailableQuantity,
  setStockQuantity,
  lockStock,
  unlockStock,
  deductStock,
};
