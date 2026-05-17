const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const razorpay = require('../../config/razorpay');
const logger = require('../../utils/logger');
const { invalidateByPattern } = require('../../utils/cache');

const createOrder = async (userId, shippingAddress) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    const cartQuery = `
      SELECT c.product_id, c.quantity, p.price, p.name
      FROM cart c
      JOIN products p ON c.product_id = p.id
      WHERE c.user_id = $1 AND p.is_active = true
    `;
    const { rows: cartItems } = await client.query(cartQuery, [userId]);
    
    if (cartItems.length === 0) {
      throw new ApiError(400, 'Cannot place order: Cart is empty');
    }
    
    const totalAmount = cartItems.reduce((acc, item) => acc + (parseFloat(item.price) * item.quantity), 0);
    
    for (const item of cartItems) {
      const lockQuery = `
        UPDATE inventory
        SET locked_quantity = locked_quantity + $1, updated_at = NOW()
        WHERE product_id = $2
        AND (quantity - locked_quantity) >= $1
        RETURNING *
      `;
      const { rows: lockResult } = await client.query(lockQuery, [item.quantity, item.product_id]);
      if (lockResult.length === 0) {
        throw new ApiError(409, `Insufficient stock for product: ${item.name}`);
      }
    }
    
    const orderQuery = `
      INSERT INTO orders (user_id, total_amount, shipping_address, status)
      VALUES ($1, $2, $3, 'pending')
      RETURNING *
    `;
    const { rows: orderRows } = await client.query(orderQuery, [userId, totalAmount, JSON.stringify(shippingAddress)]);
    const order = orderRows[0];
    
    for (const item of cartItems) {
      const itemQuery = `
        INSERT INTO order_items (order_id, product_id, quantity, unit_price)
        VALUES ($1, $2, $3, $4)
      `;
      await client.query(itemQuery, [order.id, item.product_id, item.quantity, item.price]);
    }
    
    await client.query('DELETE FROM cart WHERE user_id = $1', [userId]);
    
    let razorpayOrderId = null;
    if (razorpay) {
      try {
        const options = {
          amount: Math.round(totalAmount * 100), 
          currency: 'INR',
          receipt: `order_rcpt_${order.id.replace(/-/g, '').substring(0, 20)}`,
        };
        const rzpOrder = await razorpay.orders.create(options);
        razorpayOrderId = rzpOrder.id;
      } catch (err) {
        logger.error('Razorpay order creation failed during checkout:', err);
        throw new ApiError(500, 'Failed to initialize payment gateway order');
      }
    } else {
      logger.warn('Razorpay client not configured. Order will have NULL razorpay_order_id.');
    }
    
    const updateOrderQuery = `
      UPDATE orders
      SET razorpay_order_id = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `;
    const { rows: finalOrderRows } = await client.query(updateOrderQuery, [razorpayOrderId, order.id]);
    const finalOrder = finalOrderRows[0];
    
    await client.query('COMMIT');
    
    await invalidateByPattern('products:list:*');
    await invalidateByPattern(`ai:recommendations:${userId}`);
    for (const item of cartItems) {
      await invalidateByPattern(`products:id:${item.product_id}`);
    }
    
    return {
      order: finalOrder,
      items: cartItems,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const getUserOrders = async (userId, page = 1, limit = 10) => {
  const offset = (page - 1) * limit;
  
  const countQuery = 'SELECT COUNT(*) FROM orders WHERE user_id = $1';
  const countResult = await db.query(countQuery, [userId]);
  const total = parseInt(countResult.rows[0].count, 10);
  
  const query = `
    SELECT * FROM orders
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2 OFFSET $3
  `;
  const { rows } = await db.query(query, [userId, limit, offset]);
  
  return {
    orders: rows,
    meta: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
    },
  };
};

const getAllOrdersAdmin = async ({ page = 1, limit = 10, status = '' }) => {
  const offset = (page - 1) * limit;
  const params = [];
  let whereClauses = [];
  let paramIdx = 1;
  
  if (status) {
    whereClauses.push(`status = $${paramIdx++}`);
    params.push(status);
  }
  
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  
  const countQuery = `SELECT COUNT(*) FROM orders ${whereSql}`;
  const countResult = await db.query(countQuery, params);
  const total = parseInt(countResult.rows[0].count, 10);
  
  const query = `
    SELECT o.*, u.name as user_name, u.email as user_email
    FROM orders o
    JOIN users u ON o.user_id = u.id
    ${whereSql}
    ORDER BY o.created_at DESC
    LIMIT $${paramIdx++} OFFSET $${paramIdx++}
  `;
  
  const { rows } = await db.query(query, [...params, limit, offset]);
  
  return {
    orders: rows,
    meta: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
    },
  };
};

const getOrderById = async (id, userId, userRole) => {
  const query = `
    SELECT o.*, u.name as user_name, u.email as user_email
    FROM orders o
    JOIN users u ON o.user_id = u.id
    WHERE o.id = $1
  `;
  const { rows: orderRows } = await db.query(query, [id]);
  if (orderRows.length === 0) {
    throw new ApiError(404, 'Order not found');
  }
  
  const order = orderRows[0];
  
  if (userRole !== 'admin' && order.user_id !== userId) {
    throw new ApiError(403, 'Forbidden: You do not have permission to view this order');
  }
  
  const itemsQuery = `
    SELECT oi.*, p.name as product_name, p.images
    FROM order_items oi
    JOIN products p ON oi.product_id = p.id
    WHERE oi.order_id = $1
  `;
  const { rows: items } = await db.query(itemsQuery, [id]);
  
  return {
    order,
    items,
  };
};

const updateOrderStatus = async (id, status) => {
  const query = `
    UPDATE orders
    SET status = $1, updated_at = NOW()
    WHERE id = $2
    RETURNING *
  `;
  const { rows } = await db.query(query, [status, id]);
  if (rows.length === 0) {
    throw new ApiError(404, 'Order not found');
  }
  return rows[0];
};

const cancelOrder = async (id, userId, userRole) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    const orderQuery = 'SELECT * FROM orders WHERE id = $1 FOR UPDATE';
    const { rows: orderRows } = await client.query(orderQuery, [id]);
    if (orderRows.length === 0) {
      throw new ApiError(404, 'Order not found');
    }
    
    const order = orderRows[0];
    
    if (userRole !== 'admin' && order.user_id !== userId) {
      throw new ApiError(403, 'Forbidden: You cannot cancel this order');
    }
    
    if (order.status === 'cancelled' || order.status === 'refunded') {
      throw new ApiError(400, `Order is already ${order.status}`);
    }
    if (order.status === 'shipped' || order.status === 'delivered') {
      throw new ApiError(400, `Cannot cancel order after it has been ${order.status}`);
    }
    
    const previousStatus = order.status;
    
    const updateOrderQuery = `
      UPDATE orders
      SET status = 'cancelled', updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;
    const { rows: finalOrderRows } = await client.query(updateOrderQuery, [id]);
    const finalOrder = finalOrderRows[0];
    
    const itemsQuery = 'SELECT product_id, quantity FROM order_items WHERE order_id = $1';
    const { rows: items } = await client.query(itemsQuery, [id]);
    
    for (const item of items) {
      if (previousStatus === 'pending') {
        const unlockQuery = `
          UPDATE inventory
          SET locked_quantity = GREATEST(locked_quantity - $1, 0), updated_at = NOW()
          WHERE product_id = $2
        `;
        await client.query(unlockQuery, [item.quantity, item.product_id]);
      } else if (previousStatus === 'confirmed') {
        const restoreQuery = `
          UPDATE inventory
          SET quantity = quantity + $1, updated_at = NOW()
          WHERE product_id = $2
        `;
        await client.query(restoreQuery, [item.quantity, item.product_id]);
      }
    }
    
    await client.query('COMMIT');
    
    await invalidateByPattern('products:list:*');
    for (const item of items) {
      await invalidateByPattern(`products:id:${item.product_id}`);
    }
    
    return finalOrder;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  createOrder,
  getUserOrders,
  getAllOrdersAdmin,
  getOrderById,
  updateOrderStatus,
  cancelOrder,
};
