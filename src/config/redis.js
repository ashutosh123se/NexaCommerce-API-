const { Redis } = require('@upstash/redis');
const logger = require('../utils/logger');

let redis = null;

if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  try {
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
    logger.info('Upstash Redis client initialized successfully.');
  } catch (error) {
    logger.error('Failed to initialize Upstash Redis client:', error);
  }
} else {
  logger.warn('Upstash Redis credentials not found in environment. Caching will be disabled.');
}

module.exports = redis;
