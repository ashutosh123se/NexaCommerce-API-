const bcrypt = require('bcrypt');
const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../../utils/jwt');

const register = async ({ name, email, password, role }) => {
  const existingUser = await db.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existingUser.rows.length > 0) {
    throw new ApiError(409, 'Email is already registered');
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  
  const userResult = await db.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role, is_verified',
    [name, email, hashedPassword, role]
  );
  
  const user = userResult.rows[0];
  
  const payload = { id: user.id, role: user.role };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);
  
  const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
  await db.query('UPDATE users SET refresh_token_hash = $1 WHERE id = $2', [hashedRefreshToken, user.id]);
  
  return {
    user,
    accessToken,
    refreshToken,
  };
};

const login = async ({ email, password }) => {
  const { rows } = await db.query('SELECT * FROM users WHERE email = $1 AND is_deleted = false', [email]);
  if (rows.length === 0) {
    throw new ApiError(401, 'Invalid email or password');
  }
  
  const user = rows[0];
  
  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }
  
  const payload = { id: user.id, role: user.role };
  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken(payload);
  
  const hashedRefreshToken = await bcrypt.hash(refreshToken, 10);
  await db.query('UPDATE users SET refresh_token_hash = $1 WHERE id = $2', [hashedRefreshToken, user.id]);
  
  delete user.password_hash;
  delete user.refresh_token_hash;
  
  return {
    user,
    accessToken,
    refreshToken,
  };
};

const rotateTokens = async (incomingToken) => {
  try {
    const decoded = verifyRefreshToken(incomingToken);
    
    const { rows } = await db.query('SELECT * FROM users WHERE id = $1 AND is_deleted = false', [decoded.id]);
    if (rows.length === 0) {
      throw new ApiError(401, 'Session invalid: User not found or deactivated');
    }
    
    const user = rows[0];
    if (!user.refresh_token_hash) {
      throw new ApiError(401, 'Session has expired or logout was performed');
    }
    
    const isMatch = await bcrypt.compare(incomingToken, user.refresh_token_hash);
    if (!isMatch) {
      await db.query('UPDATE users SET refresh_token_hash = NULL WHERE id = $1', [user.id]);
      throw new ApiError(401, 'Token reuse detected. Session revoked.');
    }
    
    const payload = { id: user.id, role: user.role };
    const newAccessToken = generateAccessToken(payload);
    const newRefreshToken = generateRefreshToken(payload);
    
    const newHashedRefreshToken = await bcrypt.hash(newRefreshToken, 10);
    await db.query('UPDATE users SET refresh_token_hash = $1 WHERE id = $2', [newHashedRefreshToken, user.id]);
    
    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(401, 'Invalid or expired refresh token');
  }
};

const logout = async (userId) => {
  await db.query('UPDATE users SET refresh_token_hash = NULL WHERE id = $1', [userId]);
  return true;
};

module.exports = {
  register,
  login,
  rotateTokens,
  logout,
};
