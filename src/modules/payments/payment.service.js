const crypto = require('crypto');
const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const razorpay = require('../../config/razorpay');
const logger = require('../../utils/logger');
const { invalidateByPattern } = require('../../utils/cache');

const createRazorpayOrder = async (orderId, userId) => {
  const orderQuery = 'SELECT * FROM orders WHERE id = $1';
  const { rows } = await db.query(orderQuery, [orderId]);
  
  if (rows.length === 0) {
    throw new ApiError(404, 'Order not found');
  }
  
  const order = rows[0];
  if (order.user_id !== userId) {
    throw new ApiError(403, 'Forbidden: You do not own this order');
  }
  
  if (order.razorpay_order_id) {
    return order;
  }
  
  if (!razorpay) {
    throw new ApiError(500, 'Razorpay client not configured');
  }
  
  try {
    const options = {
      amount: Math.round(parseFloat(order.total_amount) * 100),
      currency: 'INR',
      receipt: `order_rcpt_${order.id.replace(/-/g, '').substring(0, 20)}`,
    };
    
    const rzpOrder = await razorpay.orders.create(options);
    
    const updateQuery = `
      UPDATE orders
      SET razorpay_order_id = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `;
    const { rows: updatedRows } = await db.query(updateQuery, [rzpOrder.id, orderId]);
    return updatedRows[0];
  } catch (error) {
    logger.error('Razorpay standalone order creation failed:', error);
    throw new ApiError(500, 'Failed to create payment gateway order');
  }
};

const verifyPayment = async ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  const body = razorpay_order_id + '|' + razorpay_payment_id;
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
    .update(body)
    .digest('hex');
    
  if (expectedSignature !== razorpay_signature) {
    throw new ApiError(400, 'Invalid signature: Payment verification failed');
  }
  
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    const orderQuery = 'SELECT * FROM orders WHERE razorpay_order_id = $1 FOR UPDATE';
    const { rows: orderRows } = await client.query(orderQuery, [razorpay_order_id]);
    if (orderRows.length === 0) {
      throw new ApiError(404, 'Order associated with this payment not found');
    }
    
    const order = orderRows[0];
    
    if (order.status === 'confirmed') {
      const paymentQuery = 'SELECT * FROM payments WHERE razorpay_payment_id = $1';
      const { rows: pRows } = await client.query(paymentQuery, [razorpay_payment_id]);
      await client.query('COMMIT');
      return pRows[0] || { order, status: 'confirmed' };
    }
    
    const itemsQuery = 'SELECT product_id, quantity FROM order_items WHERE order_id = $1';
    const { rows: items } = await client.query(itemsQuery, [order.id]);
    
    const updateOrderQuery = `
      UPDATE orders
      SET status = 'confirmed', updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;
    await client.query(updateOrderQuery, [order.id]);
    
    for (const item of items) {
      const deductQuery = `
        UPDATE inventory
        SET quantity = quantity - $1,
            locked_quantity = GREATEST(locked_quantity - $1, 0),
            updated_at = NOW()
        WHERE product_id = $2
        RETURNING *
      `;
      const { rows: stockResult } = await client.query(deductQuery, [item.quantity, item.product_id]);
      if (stockResult.length === 0) {
        throw new ApiError(404, `Inventory not found for product: ${item.product_id}`);
      }
    }
    
    const paymentInsertQuery = `
      INSERT INTO payments (order_id, razorpay_payment_id, razorpay_order_id, razorpay_signature, amount, currency, status)
      VALUES ($1, $2, $3, $4, $5, 'INR', 'captured')
      RETURNING *
    `;
    const { rows: paymentRows } = await client.query(paymentInsertQuery, [
      order.id,
      razorpay_payment_id,
      razorpay_order_id,
      razorpay_signature,
      order.total_amount,
    ]);
    
    await client.query('COMMIT');
    
    await invalidateByPattern('products:list:*');
    for (const item of items) {
      await invalidateByPattern(`products:id:${item.product_id}`);
    }
    
    return paymentRows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const handleWebhook = async (rawBody, signature) => {
  const expectedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET || '')
    .update(rawBody)
    .digest('hex');
    
  if (expectedSignature !== signature) {
    throw new ApiError(400, 'Invalid webhook signature');
  }
  
  const eventData = JSON.parse(rawBody);
  const event = eventData.event;
  
  logger.info(`Received Razorpay webhook event: ${event}`);
  
  if (event === 'payment.captured') {
    const paymentPayload = eventData.payload.payment.entity;
    const razorpay_order_id = paymentPayload.order_id;
    const razorpay_payment_id = paymentPayload.id;
    const amount = paymentPayload.amount / 100;
    
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      
      const orderQuery = 'SELECT * FROM orders WHERE razorpay_order_id = $1 FOR UPDATE';
      const { rows: orderRows } = await client.query(orderQuery, [razorpay_order_id]);
      if (orderRows.length === 0) {
        logger.warn(`Webhook: Order with Razorpay order ID ${razorpay_order_id} not found`);
        await client.query('COMMIT');
        return;
      }
      
      const order = orderRows[0];
      
      if (order.status !== 'confirmed') {
        const itemsQuery = 'SELECT product_id, quantity FROM order_items WHERE order_id = $1';
        const { rows: items } = await client.query(itemsQuery, [order.id]);
        
        await client.query(`UPDATE orders SET status = 'confirmed', updated_at = NOW() WHERE id = $1`, [order.id]);
        
        for (const item of items) {
          const deductQuery = `
            UPDATE inventory
            SET quantity = quantity - $1,
                locked_quantity = GREATEST(locked_quantity - $1, 0),
                updated_at = NOW()
            WHERE product_id = $2
          `;
          await client.query(deductQuery, [item.quantity, item.product_id]);
        }
        
        const paymentCheck = await client.query('SELECT id FROM payments WHERE razorpay_payment_id = $1', [razorpay_payment_id]);
        if (paymentCheck.rows.length === 0) {
          const paymentInsert = `
            INSERT INTO payments (order_id, razorpay_payment_id, razorpay_order_id, amount, currency, status)
            VALUES ($1, $2, $3, $4, 'INR', 'captured')
          `;
          await client.query(paymentInsert, [order.id, razorpay_payment_id, razorpay_order_id, amount]);
        }
        
        await invalidateByPattern('products:list:*');
        for (const item of items) {
          await invalidateByPattern(`products:id:${item.product_id}`);
        }
      }
      
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Webhook payment.captured processing failed:', error);
      throw error;
    } finally {
      client.release();
    }
  } else if (event === 'payment.failed') {
    const paymentPayload = eventData.payload.payment.entity;
    const razorpay_order_id = paymentPayload.order_id;
    const razorpay_payment_id = paymentPayload.id;
    const amount = paymentPayload.amount / 100;
    
    const orderQuery = 'SELECT id FROM orders WHERE razorpay_order_id = $1';
    const { rows } = await db.query(orderQuery, [razorpay_order_id]);
    if (rows.length > 0) {
      const orderId = rows[0].id;
      const paymentInsert = `
        INSERT INTO payments (order_id, razorpay_payment_id, razorpay_order_id, amount, currency, status)
        VALUES ($1, $2, $3, $4, 'INR', 'failed')
        ON CONFLICT DO NOTHING
      `;
      await db.query(paymentInsert, [orderId, razorpay_payment_id, razorpay_order_id, amount]);
    }
  } else if (event === 'refund.processed') {
    const refundPayload = eventData.payload.refund.entity;
    const razorpay_payment_id = refundPayload.payment_id;
    const refund_id = refundPayload.id;
    
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      
      const paymentQuery = 'SELECT * FROM payments WHERE razorpay_payment_id = $1 FOR UPDATE';
      const { rows: paymentRows } = await client.query(paymentQuery, [razorpay_payment_id]);
      if (paymentRows.length > 0) {
        const payment = paymentRows[0];
        
        await client.query(
          `UPDATE payments SET status = 'refunded', refund_id = $1 WHERE id = $2`,
          [refund_id, payment.id]
        );
        
        await client.query(
          `UPDATE orders SET status = 'refunded', updated_at = NOW() WHERE id = $1`,
          [payment.order_id]
        );
        
        const itemsQuery = 'SELECT product_id, quantity FROM order_items WHERE order_id = $1';
        const { rows: items } = await client.query(itemsQuery, [payment.order_id]);
        
        for (const item of items) {
          const restoreQuery = `
            UPDATE inventory
            SET quantity = quantity + $1, updated_at = NOW()
            WHERE product_id = $2
          `;
          await client.query(restoreQuery, [item.quantity, item.product_id]);
        }
        
        await invalidateByPattern('products:list:*');
        for (const item of items) {
          await invalidateByPattern(`products:id:${item.product_id}`);
        }
      }
      
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Webhook refund.processed processing failed:', error);
      throw error;
    } finally {
      client.release();
    }
  }
  
  return true;
};

const refundPayment = async (paymentId) => {
  if (!razorpay) {
    throw new ApiError(500, 'Razorpay client not configured');
  }
  
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    const paymentQuery = 'SELECT * FROM payments WHERE id = $1 FOR UPDATE';
    const { rows: paymentRows } = await client.query(paymentQuery, [paymentId]);
    if (paymentRows.length === 0) {
      throw new ApiError(404, 'Payment record not found');
    }
    
    const payment = paymentRows[0];
    if (payment.status !== 'captured') {
      throw new ApiError(400, `Only captured payments can be refunded. Current status: ${payment.status}`);
    }
    
    let refund;
    try {
      refund = await razorpay.payments.refund(payment.razorpay_payment_id, {
        amount: Math.round(parseFloat(payment.amount) * 100),
      });
    } catch (err) {
      logger.error('Razorpay refund API call failed:', err);
      throw new ApiError(500, `Razorpay refund failed: ${err.message}`);
    }
    
    const updatePayment = `
      UPDATE payments
      SET status = 'refunded', refund_id = $1
      WHERE id = $2
      RETURNING *
    `;
    const { rows: updatedPaymentRows } = await client.query(updatePayment, [refund.id, payment.id]);
    const updatedPayment = updatedPaymentRows[0];
    
    await client.query(
      `UPDATE orders SET status = 'refunded', updated_at = NOW() WHERE id = $1`,
      [payment.order_id]
    );
    
    const itemsQuery = 'SELECT product_id, quantity FROM order_items WHERE order_id = $1';
    const { rows: items } = await client.query(itemsQuery, [payment.order_id]);
    
    for (const item of items) {
      const restoreQuery = `
        UPDATE inventory
        SET quantity = quantity + $1, updated_at = NOW()
        WHERE product_id = $2
      `;
      await client.query(restoreQuery, [item.quantity, item.product_id]);
    }
    
    await client.query('COMMIT');
    
    await invalidateByPattern('products:list:*');
    for (const item of items) {
      await invalidateByPattern(`products:id:${item.product_id}`);
    }
    
    return updatedPayment;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  createRazorpayOrder,
  verifyPayment,
  handleWebhook,
  refundPayment,
};
