const db = require('../../config/db');
const ApiError = require('../../utils/ApiError');
const { getCache, setCache, invalidateByPattern } = require('../../utils/cache');
const { generateEmbedding } = require('../../utils/embeddings');
const logger = require('../../utils/logger');

const triggerEmbeddingUpdate = async (product) => {
  try {
    const textToEmbed = `${product.name} ${product.description || ''} ${product.category || ''}`;
    const embedding = await generateEmbedding(textToEmbed);
    if (embedding) {
      const vectorStr = `[${embedding.join(',')}]`;
      await db.query('UPDATE products SET embedding = $1 WHERE id = $2', [vectorStr, product.id]);
      logger.info(`Async semantic embedding updated for product ${product.id}`);
    }
  } catch (error) {
    logger.error(`Failed to generate async semantic embedding for product ${product.id}:`, error);
  }
};


const createProduct = async (sellerId, { name, description, price, category, images }) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    const productQuery = `
      INSERT INTO products (seller_id, name, description, price, category, images)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;
    const productResult = await client.query(productQuery, [sellerId, name, description, price, category, images]);
    const product = productResult.rows[0];
    
    const inventoryQuery = `
      INSERT INTO inventory (product_id, quantity, locked_quantity)
      VALUES ($1, 0, 0)
    `;
    await client.query(inventoryQuery, [product.id]);
    
    await client.query('COMMIT');
    
    await invalidateByPattern('products:list:*');
    
    triggerEmbeddingUpdate(product);
    
    return product;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const getProducts = async ({ page = 1, limit = 10, category = '', search = '', minPrice = '', maxPrice = '' }) => {
  const cacheKey = `products:list:${page}:${limit}:${category}:${search}:${minPrice}:${maxPrice}`;
  
  const cachedData = await getCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }
  
  const params = [];
  let whereClauses = ['is_active = true'];
  let paramIdx = 1;
  
  if (category) {
    whereClauses.push(`category = $${paramIdx++}`);
    params.push(category);
  }
  
  if (search) {
    whereClauses.push(`(name ILIKE $${paramIdx} OR description ILIKE $${paramIdx})`);
    paramIdx++;
    params.push(`%${search}%`);
  }
  
  if (minPrice) {
    whereClauses.push(`price >= $${paramIdx++}`);
    params.push(parseFloat(minPrice));
  }
  
  if (maxPrice) {
    whereClauses.push(`price <= $${paramIdx++}`);
    params.push(parseFloat(maxPrice));
  }
  
  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  
  const countQuery = `SELECT COUNT(*) FROM products ${whereSql}`;
  const countResult = await db.query(countQuery, params);
  const total = parseInt(countResult.rows[0].count, 10);
  
  const offset = (page - 1) * limit;
  const productsQuery = `
    SELECT p.*, COALESCE(i.quantity - i.locked_quantity, 0) as available_quantity
    FROM products p
    LEFT JOIN inventory i ON p.id = i.product_id
    ${whereSql}
    ORDER BY p.created_at DESC
    LIMIT $${paramIdx++} OFFSET $${paramIdx++}
  `;
  
  const queryParams = [...params, parseInt(limit, 10), offset];
  const { rows } = await db.query(productsQuery, queryParams);
  
  const result = {
    products: rows,
    meta: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
    },
  };
  
  await setCache(cacheKey, result, 300);
  
  return result;
};

const getProductById = async (id) => {
  const cacheKey = `products:id:${id}`;
  
  const cachedData = await getCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }
  
  const query = `
    SELECT p.*, COALESCE(i.quantity - i.locked_quantity, 0) as available_quantity
    FROM products p
    LEFT JOIN inventory i ON p.id = i.product_id
    WHERE p.id = $1 AND p.is_active = true
  `;
  const { rows } = await db.query(query, [id]);
  
  if (rows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }
  
  const product = rows[0];
  
  await setCache(cacheKey, product, 600);
  
  return product;
};

const updateProduct = async (id, sellerId, userRole, updateData) => {
  const checkQuery = 'SELECT seller_id FROM products WHERE id = $1 AND is_active = true';
  const { rows: checkRows } = await db.query(checkQuery, [id]);
  
  if (checkRows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }
  
  if (userRole !== 'admin' && checkRows[0].seller_id !== sellerId) {
    throw new ApiError(403, 'Forbidden: You do not own this product');
  }
  
  const fields = [];
  const params = [];
  let paramIdx = 1;
  
  Object.keys(updateData).forEach((key) => {
    if (updateData[key] !== undefined) {
      fields.push(`${key} = $${paramIdx++}`);
      params.push(updateData[key]);
    }
  });
  
  if (fields.length === 0) {
    throw new ApiError(400, 'No fields to update');
  }
  
  params.push(id);
  const query = `
    UPDATE products
    SET ${fields.join(', ')}, updated_at = NOW()
    WHERE id = $${paramIdx} AND is_active = true
    RETURNING *
  `;
  
  const { rows } = await db.query(query, params);
  const updatedProduct = rows[0];
  
  await invalidateByPattern(`products:id:${id}`);
  await invalidateByPattern('products:list:*');
  
  triggerEmbeddingUpdate(updatedProduct);
  
  return updatedProduct;
};

const deleteProduct = async (id, sellerId, userRole) => {
  const checkQuery = 'SELECT seller_id FROM products WHERE id = $1 AND is_active = true';
  const { rows: checkRows } = await db.query(checkQuery, [id]);
  
  if (checkRows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }
  
  if (userRole !== 'admin' && checkRows[0].seller_id !== sellerId) {
    throw new ApiError(403, 'Forbidden: You do not own this product');
  }
  
  const query = 'UPDATE products SET is_active = false, updated_at = NOW() WHERE id = $1 AND is_active = true';
  await db.query(query, [id]);
  
  await invalidateByPattern(`products:id:${id}`);
  await invalidateByPattern('products:list:*');
  
  return true;
};

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
