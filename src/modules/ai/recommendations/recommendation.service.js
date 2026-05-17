const db = require('../../../config/db');
const { generateEmbedding } = require('../../../utils/embeddings');
const { getCache, setCache } = require('../../../utils/cache');
const ApiError = require('../../../utils/ApiError');

const getUserRecommendations = async (userId) => {
  const cacheKey = `ai:recommendations:${userId}`;
  
  const cachedData = await getCache(cacheKey);
  if (cachedData) {
    return cachedData;
  }
  
  const historyQuery = `
    SELECT p.name, p.category, p.description
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN products p ON p.id = oi.product_id
    WHERE o.user_id = $1
      AND o.status IN ('confirmed','delivered')
    ORDER BY o.created_at DESC
    LIMIT 5
  `;
  
  const { rows: history } = await db.query(historyQuery, [userId]);
  
  if (history.length === 0) {
    const fallbackQuery = `
      SELECT p.id, p.name, p.price, p.category, p.images, 
             COALESCE(AVG(r.rating), 0) as avg_rating, 
             COUNT(r.id) as review_count
      FROM products p
      LEFT JOIN reviews r ON p.id = r.product_id
      WHERE p.is_active = true
      GROUP BY p.id
      ORDER BY avg_rating DESC, review_count DESC, p.created_at DESC
      LIMIT 8
    `;
    const { rows: fallbackProducts } = await db.query(fallbackQuery);
    
    await setCache(cacheKey, fallbackProducts, 1800);
    return fallbackProducts;
  }
  
  const preferenceItems = history.map((item) => `${item.name} (${item.category}): ${item.description || ''}`).join('. ');
  const preferenceText = `User likes: ${preferenceItems}`;
  
  const embedding = await generateEmbedding(preferenceText);
  if (!embedding) {
    const fallbackQuery = `
      SELECT p.id, p.name, p.price, p.category, p.images, COALESCE(AVG(r.rating), 0) as avg_rating
      FROM products p
      LEFT JOIN reviews r ON p.id = r.product_id
      WHERE p.is_active = true
      GROUP BY p.id
      ORDER BY avg_rating DESC, p.created_at DESC
      LIMIT 8
    `;
    const { rows: fallbackProducts } = await db.query(fallbackQuery);
    return fallbackProducts;
  }
  
  const vectorStr = `[${embedding.join(',')}]`;
  
  const recommendQuery = `
    SELECT id, name, price, category, images,
           1 - (embedding <=> $1::vector) AS similarity
    FROM products
    WHERE is_active = true
      AND embedding IS NOT NULL
      AND id NOT IN (
        SELECT DISTINCT oi.product_id FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.user_id = $2
      )
    ORDER BY embedding <=> $1::vector
    LIMIT 8
  `;
  
  const { rows: recommendedProducts } = await db.query(recommendQuery, [vectorStr, userId]);
  
  await setCache(cacheKey, recommendedProducts, 1800);
  
  return recommendedProducts;
};

module.exports = {
  getUserRecommendations,
};
