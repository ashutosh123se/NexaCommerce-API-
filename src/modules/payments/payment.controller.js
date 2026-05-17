const paymentService = require('./payment.service');
const ApiResponse = require('../../utils/ApiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const createOrder = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const { orderId } = req.body;
  if (!orderId) {
    throw new ApiError(400, 'orderId is required');
  }
  const result = await paymentService.createRazorpayOrder(orderId, userId);
  res.status(200).json(new ApiResponse(200, result, 'Razorpay order created successfully'));
});

const verify = asyncHandler(async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    throw new ApiError(400, 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required');
  }
  
  const payment = await paymentService.verifyPayment({
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  });
  
  res.status(200).json(new ApiResponse(200, payment, 'Payment verified successfully'));
});

const webhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (!signature) {
    throw new ApiError(400, 'x-razorpay-signature header is missing');
  }
  
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
  await paymentService.handleWebhook(rawBody, signature);
  
  res.status(200).json({ success: true });
});

const refund = asyncHandler(async (req, res) => {
  const { paymentId } = req.params;
  const payment = await paymentService.refundPayment(paymentId);
  res.status(200).json(new ApiResponse(200, payment, 'Refund processed successfully'));
});

module.exports = {
  createOrder,
  verify,
  webhook,
  refund,
};
