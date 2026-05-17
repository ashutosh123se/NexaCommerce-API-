const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const hpp = require('hpp');
const xss = require('xss-clean');

const logger = require('./utils/logger');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const productRoutes = require('./modules/products/product.routes');
const inventoryRoutes = require('./modules/inventory/inventory.routes');
const cartRoutes = require('./modules/cart/cart.routes');
const orderRoutes = require('./modules/orders/order.routes');
const paymentRoutes = require('./modules/payments/payment.routes');
const aiSearchRoutes = require('./modules/ai/search/search.routes');
const aiRecommendRoutes = require('./modules/ai/recommendations/recommendation.routes');
const aiReviewRoutes = require('./modules/ai/reviews/review.routes');
const aiDescriptionRoutes = require('./modules/ai/descriptions/description.routes');

const app = express();

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// Security Middlewares
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || '*', credentials: true }));
app.use(hpp());
app.use(xss());

// Webhook raw route interceptor (Must be placed before express.json() body parsing)
app.use('/api/v1/payments/webhook', express.raw({ type: 'application/json' }));

// Global JSON and URL Encoding parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API prefix mount
const apiPrefix = process.env.API_PREFIX || '/api/v1';

app.use(`${apiPrefix}/auth`, authRoutes);
app.use(`${apiPrefix}/users`, userRoutes);
app.use(`${apiPrefix}/products`, productRoutes);
app.use(`${apiPrefix}/inventory`, inventoryRoutes);
app.use(`${apiPrefix}/cart`, cartRoutes);
app.use(`${apiPrefix}/orders`, orderRoutes);
app.use(`${apiPrefix}/payments`, paymentRoutes);

app.use(`${apiPrefix}/ai`, aiSearchRoutes);
app.use(`${apiPrefix}/ai`, aiRecommendRoutes);
app.use(`${apiPrefix}/ai`, aiReviewRoutes);
app.use(`${apiPrefix}/reviews`, aiReviewRoutes);
app.use(`${apiPrefix}/ai`, aiDescriptionRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ success: true, status: 'ok', timestamp: new Date() });
});

// 404 & Error Handlers
app.use(notFound);
app.use(errorHandler);

module.exports = app;
