const { Pool } = require('@neondatabase/serverless');
const logger = require('../utils/logger');

if (!process.env.DATABASE_URL) {
  logger.error('DATABASE_URL is not set in environment variables');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false // safe and commonly required for serverless connections
  },
});

pool.on('error', (err) => {
  logger.error('Unexpected error on idle PostgreSQL client:', err);
});

module.exports = {
  query: (text, params) => {
    if (process.env.NODE_ENV === 'development') {
      logger.debug(`Executing query: ${text} | Params: ${JSON.stringify(params)}`);
    }
    return pool.query(text, params);
  },
  pool,
};
