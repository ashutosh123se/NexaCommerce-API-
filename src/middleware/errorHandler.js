const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  let error = err;

  // If it's not already an instance of ApiError, normalize it
  if (!(error instanceof ApiError)) {
    const statusCode = error.statusCode || 500;
    const message = error.message || 'Something went wrong';
    
    // Map JSON Web Token errors to 401 Unauthorized
    if (error.name === 'JsonWebTokenError' || error.name === 'NotBeforeError') {
      error = new ApiError(401, 'Unauthorized: Invalid token');
    } else if (error.name === 'TokenExpiredError') {
      error = new ApiError(401, 'Unauthorized: Token has expired');
    } else {
      error = new ApiError(statusCode, message, [], err.stack);
    }
  }

  // Log error
  if (error.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} - Status: ${error.statusCode} - Error: ${error.message}\n${error.stack}`);
  } else {
    logger.warn(`${req.method} ${req.originalUrl} - Status: ${error.statusCode} - Client Error: ${error.message}`);
  }

  const responseBody = {
    success: false,
    message: error.message,
    errors: error.errors || [],
  };

  // Include stack trace only in development environment
  if (process.env.NODE_ENV === 'development' && error.statusCode >= 500) {
    responseBody.stack = error.stack;
  }

  res.status(error.statusCode).json(responseBody);
};

module.exports = errorHandler;
