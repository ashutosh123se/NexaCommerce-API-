const db = require('../../../config/db');
const ApiError = require('../../../utils/ApiError');
const Anthropic = require('@anthropic-ai/sdk');
const { getCache, setCache, invalidateByPattern } = require('../../../utils/cache');
const logger = require('../../../utils/logger');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || 'fake-key' });

const createReview = async (userId, productId, { rating, comment }) => {
  if (rating < 1 || rating > 5) {
    throw new ApiError(400, 'Rating must be between 1 and 5');
  }
  if (!comment || comment.trim() === '') {
    throw new ApiError(400, 'Review comment is required');
  }

  const productCheck = await db.query('SELECT id FROM products WHERE id = $1 AND is_active = true', [productId]);
  if (productCheck.rows.length === 0) {
    throw new ApiError(404, 'Product not found');
  }

  try {
    const query = `
      INSERT INTO reviews (product_id, user_id, rating, comment)
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `;
    const { rows } = await db.query(query, [productId, userId, rating, comment.trim()]);
    
    await invalidateByPattern(`ai:review-summary:${productId}`);
    
    return rows[0];
  } catch (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'You have already reviewed this product');
    }
    throw error;
  }
};

const getProductReviews = async (productId) => {
  const query = `
    SELECT r.*, u.name as user_name
    FROM reviews r
    JOIN users u ON r.user_id = u.id
    WHERE r.product_id = $1
    ORDER BY r.created_at DESC
  `;
  const { rows } = await db.query(query, [productId]);
  return rows;
};

const deleteReview = async (reviewId, userId) => {
  const checkQuery = 'SELECT user_id, product_id FROM reviews WHERE id = $1';
  const { rows: checkRows } = await db.query(checkQuery, [reviewId]);
  if (checkRows.length === 0) {
    throw new ApiError(404, 'Review not found');
  }

  const review = checkRows[0];
  if (review.user_id !== userId) {
    throw new ApiError(403, 'Forbidden: You cannot delete another user\'s review');
  }

  await db.query('DELETE FROM reviews WHERE id = $1', [reviewId]);

  await invalidateByPattern(`ai:review-summary:${review.product_id}`);

  return true;
};

const summarizeProductReviews = async (productId) => {
  const cacheKey = `ai:review-summary:${productId}`;
  
  const cachedSummary = await getCache(cacheKey);
  if (cachedSummary) {
    return cachedSummary;
  }

  const reviews = await getProductReviews(productId);
  
  if (reviews.length < 3) {
    return {
      summary: null,
      reason: 'Not enough reviews yet'
    };
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    logger.warn('ANTHROPIC_API_KEY is not configured. Bypassing review summarization.');
    throw new ApiError(503, 'AI service unavailable: Anthropic API key is not configured');
  }

  try {
    const reviewText = reviews.map((r, i) =>
      `Review ${i+1} (${r.rating}/5): ${r.comment}`
    ).join('\n');

    const message = await anthropic.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: `You are a product review analyst. Summarize these customer reviews 
        into a structured JSON object. Return ONLY valid JSON, no markdown.
        
        Reviews:
        ${reviewText}
        
        Return this exact JSON structure:
        {
          "overall_sentiment": "positive | mixed | negative",
          "average_rating": <number 1-5>,
          "total_reviews": <number>,
          "summary": "<2-3 sentence overall summary>",
          "pros": ["<pro 1>", "<pro 2>", "<pro 3>"],
          "cons": ["<con 1>", "<con 2>"],
          "recommendation": "<one line buy recommendation>"
        }`
      }]
    });

    const responseText = message.content[0].text;
    
    try {
      const jsonStart = responseText.indexOf('{');
      const jsonEnd = responseText.lastIndexOf('}');
      if (jsonStart === -1 || jsonEnd === -1) {
        throw new Error('Invalid JSON encapsulation');
      }
      const jsonString = responseText.substring(jsonStart, jsonEnd + 1);
      const summaryJson = JSON.parse(jsonString);
      
      await setCache(cacheKey, summaryJson, 3600);
      return summaryJson;
    } catch (parseError) {
      logger.error('Failed to parse Anthropic response as JSON:', responseText, parseError);
      throw new ApiError(502, 'AI service returned a malformed response');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('Anthropic API call failed:', error);
    throw new ApiError(503, `AI service unavailable: Review summarization failed: ${error.message}`);
  }
};

module.exports = {
  createReview,
  getProductReviews,
  deleteReview,
  summarizeProductReviews,
};
