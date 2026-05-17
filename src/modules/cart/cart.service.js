const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const getCart = async (userId) => {
  const query = `
    SELECT c.product_id, c.quantity, p.name, p.price, p.category, p.images,
           COALESCE(i.quantity - i.locked_quantity, 0) as available_quantity,
           (p.price * c.quantity) as item_total
    FROM cart c
    JOIN products p ON c.product_id = p.id
    LEFT JOIN inventory i ON p.id = i.product_id
    WHERE c.user_id = $1 AND p.is_active = true
  `;
  const { rows } = await db.query(query, [userId]);
  
  const subtotal = rows.reduce((acc, row) => acc + parseFloat(row.item_total), 0);
  
  return {
    items: rows,
    subtotal: parseFloat(subtotal.toFixed(2)),
  };
};

const addToCart = async (userId, { productId, quantity }) => {
  if (quantity <= 0) {
    throw new ApiError(400, 'Quantity must be greater than 0');
  }
  
  const productQuery = 'SELECT id, name, price FROM products WHERE id = $1 AND is_active = true';
  const { rows: productRows } = await db.query(productQuery, [productId]);
  if (productRows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }
  
  const inventoryQuery = 'SELECT (quantity - locked_quantity) as available_quantity FROM inventory WHERE product_id = $1';
  const { rows: inventoryRows } = await db.query(inventoryQuery, [productId]);
  const availableStock = inventoryRows.length > 0 ? inventoryRows[0].available_quantity : 0;
  
  if (availableStock < quantity) {
    throw new ApiError(409, `Insufficient stock. Only ${availableStock} items available.`);
  }
  
  const cartQuery = `
    INSERT INTO cart (user_id, product_id, quantity)
    VALUES ($1, $2, $3)
    ON CONFLICT (user_id, product_id)
    DO UPDATE SET quantity = cart.quantity + EXCLUDED.quantity
    RETURNING *
  `;
  const { rows } = await db.query(cartQuery, [userId, productId, quantity]);
  return rows[0];
};

const updateCartQuantity = async (userId, { productId, quantity }) => {
  if (quantity <= 0) {
    throw new ApiError(400, 'Quantity must be greater than 0');
  }
  
  const inventoryQuery = 'SELECT (quantity - locked_quantity) as available_quantity FROM inventory WHERE product_id = $1';
  const { rows: inventoryRows } = await db.query(inventoryQuery, [productId]);
  const availableStock = inventoryRows.length > 0 ? inventoryRows[0].available_quantity : 0;
  
  if (availableStock < quantity) {
    throw new ApiError(409, `Insufficient stock. Only ${availableStock} items available.`);
  }
  
  const query = `
    UPDATE cart
    SET quantity = $1
    WHERE user_id = $2 AND product_id = $3
    RETURNING *
  `;
  const { rows } = await db.query(query, [quantity, userId, productId]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Item not found in your cart');
  }
  return rows[0];
};

const removeFromCart = async (userId, productId) => {
  const query = 'DELETE FROM cart WHERE user_id = $1 AND product_id = $2 RETURNING *';
  const { rows } = await db.query(query, [userId, productId]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Item not found in your cart');
  }
  return true;
};

const clearCart = async (userId) => {
  await db.query('DELETE FROM cart WHERE user_id = $1', [userId]);
  return true;
};

module.exports = {
  getCart,
  addToCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
};
