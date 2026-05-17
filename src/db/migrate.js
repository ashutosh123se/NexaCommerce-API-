const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const logger = require('../utils/logger');

// Load environment variables if running directly
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

const runMigrations = async () => {
  try {
    logger.info('Reading migrations.sql file...');
    const sqlPath = path.join(__dirname, 'migrations.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');

    logger.info('Connecting to Neon PostgreSQL and executing migrations...');
    await db.query(sql);

    logger.info('Database migrations completed successfully!');
    process.exit(0);
  } catch (error) {
    logger.error('Failed to execute database migrations:', error);
    process.exit(1);
  }
};

runMigrations();
module.exports = runMigrations;
