const db = require('../../../config/db');
const { generateEmbedding } = require('../../../utils/embeddings');
const { getCache, setCache } = require('../../../utils/cache');
const ApiError = require('../../../utils/ApiError');

const searchProductsSemantically = async (query) => {
  if (!query || query.trim() === '') {
    throw new ApiError(400, 'Query parameter is required');
  }

  const trimmedQuery = query.toLowerCase().trim();
  const cacheKey = `ai:search:${encodeURIComponent(trimmedQuery)}`;
  
  const cachedResult = await getCache(cacheKey);
  if (cachedResult) {
    return cachedResult;
  }
  
  const embedding = await generateEmbedding(trimmedQuery);
  if (!embedding) {
    throw new ApiError(500, 'Failed to generate search vector embedding');
  }
  
  const vectorStr = `[${embedding.join(',')}]`;
  
  const sql = `
    SELECT id, name, description, price, category, images,
           1 - (embedding <=> $1::vector) AS similarity
    FROM products
    WHERE is_active = true
      AND embedding IS NOT NULL
    ORDER BY embedding <=> $1::vector
    LIMIT 10
  `;
  
  const { rows } = await db.query(sql, [vectorStr]);
  
  await setCache(cacheKey, rows, 600);
  
  return rows;
};

module.exports = {
  searchProductsSemantically,
};
