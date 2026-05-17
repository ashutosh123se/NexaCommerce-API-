const redis = require('../config/redis');
const logger = require('./logger');

const getCache = async (key) => {
  if (!redis) return null;
  try {
    const data = await redis.get(key);
    if (!data) return null;
    return typeof data === 'string' ? JSON.parse(data) : data;
  } catch (error) {
    logger.error(`Cache GET error for key ${key}: ${error.message}`);
    return null;
  }
};

const setCache = async (key, data, ttlSeconds) => {
  if (!redis) return false;
  try {
    const value = JSON.stringify(data);
    if (ttlSeconds) {
      await redis.set(key, value, { ex: ttlSeconds });
    } else {
      await redis.set(key, value);
    }
    return true;
  } catch (error) {
    logger.error(`Cache SET error for key ${key}: ${error.message}`);
    return false;
  }
};

const invalidateByPattern = async (pattern) => {
  if (!redis) return false;
  try {
    const keys = await redis.keys(pattern);
    if (keys && keys.length > 0) {
      await redis.del(...keys);
      logger.info(`Invalidated ${keys.length} keys matching pattern: ${pattern}`);
    }
    return true;
  } catch (error) {
    logger.error(`Cache Invalidation error for pattern ${pattern}: ${error.message}`);
    return false;
  }
};

module.exports = {
  getCache,
  setCache,
  invalidateByPattern,
};
