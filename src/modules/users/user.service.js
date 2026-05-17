const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');

const getAllUsers = async (page = 1, limit = 10) => {
  const offset = (page - 1) * limit;
  
  const countResult = await db.query('SELECT COUNT(*) FROM users WHERE is_deleted = false');
  const total = parseInt(countResult.rows[0].count, 10);
  
  const { rows } = await db.query(
    'SELECT id, name, email, role, is_verified, created_at, updated_at FROM users WHERE is_deleted = false ORDER BY created_at DESC LIMIT $1 OFFSET $2',
    [limit, offset]
  );
  
  return {
    users: rows,
    meta: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
    },
  };
};

const getUserById = async (id) => {
  const { rows } = await db.query(
    'SELECT id, name, email, role, is_verified, created_at, updated_at FROM users WHERE id = $1 AND is_deleted = false',
    [id]
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'User not found');
  }
  return rows[0];
};

const updateUserRole = async (id, role) => {
  const { rows } = await db.query(
    'UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2 AND is_deleted = false RETURNING id, name, email, role, updated_at',
    [role, id]
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'User not found');
  }
  return rows[0];
};

const softDeleteUser = async (id) => {
  const { rows } = await db.query(
    'UPDATE users SET is_deleted = true, refresh_token_hash = NULL, updated_at = NOW() WHERE id = $1 AND is_deleted = false RETURNING id',
    [id]
  );
  if (rows.length === 0) {
    throw new ApiError(404, 'User not found or already deleted');
  }
  return true;
};

module.exports = {
  getAllUsers,
  getUserById,
  updateUserRole,
  softDeleteUser,
};
