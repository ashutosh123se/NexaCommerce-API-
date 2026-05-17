const { OpenAI } = require('openai');
const ApiError = require('./ApiError');
const logger = require('./logger');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || 'fake-key' });

async function generateEmbedding(text) {
  if (!process.env.OPENAI_API_KEY) {
    logger.warn('OPENAI_API_KEY is not configured. Bypassing embedding generation.');
    return null;
  }
  
  try {
    const cleanedText = text.replace(/\n/g, ' ').slice(0, 8000);
    const response = await openai.embeddings.create({
      model: 'text-embedding-ada-002',
      input: cleanedText,
    });
    
    if (!response.data || response.data.length === 0 || !response.data[0].embedding) {
      throw new ApiError(502, 'OpenAI embeddings response malformed');
    }
    
    return response.data[0].embedding;
  } catch (error) {
    logger.error('Error in OpenAI generateEmbedding:', error);
    throw new ApiError(503, `AI service unavailable: Embedding generation failed: ${error.message}`);
  }
}

module.exports = {
  generateEmbedding,
};
