const Razorpay = require('razorpay');
const logger = require('../utils/logger');

let razorpay = null;

if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
  try {
    razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    logger.info('Razorpay SDK initialized successfully.');
  } catch (error) {
    logger.error('Failed to initialize Razorpay SDK:', error);
  }
} else {
  logger.warn('Razorpay credentials missing in environment variables. Payments will fail.');
}

module.exports = razorpay;
