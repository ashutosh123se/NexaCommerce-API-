const { verifyAccessToken } = require('../utils/jwt');
const ApiError = require('../utils/ApiError');
const db = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const auth = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new ApiError(401, 'Access token is missing or invalid');
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyAccessToken(token);
    
    const userQuery = 'SELECT id, name, email, role, is_verified, is_deleted FROM users WHERE id = $1';
    const { rows } = await db.query(userQuery, [decoded.id]);
    
    if (rows.length === 0) {
      throw new ApiError(401, 'User associated with this token does not exist');
    }
    
    const user = rows[0];
    if (user.is_deleted) {
      throw new ApiError(401, 'User account has been deleted');
    }
    
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new ApiError(401, 'Access token has expired');
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(401, 'Unauthorized: Invalid access token');
  }
});

module.exports = auth;
