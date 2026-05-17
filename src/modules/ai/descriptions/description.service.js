const { OpenAI } = require('openai');
const ApiError = require('../../../utils/ApiError');
const logger = require('../../../utils/logger');

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || 'fake-key' });

const generateDescription = async ({ specs, tone = 'professional' }) => {
  if (!specs || specs.trim() === '') {
    throw new ApiError(400, 'Product specifications text is required');
  }

  if (!process.env.OPENAI_API_KEY) {
    logger.warn('OPENAI_API_KEY is not configured. Bypassing description generation.');
    throw new ApiError(503, 'AI service unavailable: OpenAI API key is not configured');
  }

  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are an expert e-commerce copywriter. Generate compelling, SEO-optimized product content. Always respond with valid JSON only. No markdown.'
        },
        {
          role: 'user',
          content: `Generate a product listing from these specs using a ${tone} tone:
        
        Specs: ${specs}
        
        Return this exact JSON:
        {
          "name": "<product name>",
          "description": "<150-200 word description>",
          "category": "<single category word>",
          "tags": ["<tag1>", "<tag2>", "<tag3>", "<tag4>", "<tag5>"]
        }`
        }
      ],
      temperature: 0.7,
      max_tokens: 600
    });

    const responseContent = completion.choices[0].message.content;
    
    try {
      const jsonStart = responseContent.indexOf('{');
      const jsonEnd = responseContent.lastIndexOf('}');
      if (jsonStart === -1 || jsonEnd === -1) {
        throw new Error('Invalid JSON encapsulation in AI response');
      }
      const jsonString = responseContent.substring(jsonStart, jsonEnd + 1);
      const parsedData = JSON.parse(jsonString);
      
      if (!parsedData.name || !parsedData.description || !parsedData.category || !parsedData.tags) {
        throw new Error('Missing required schema fields in JSON');
      }
      
      return parsedData;
    } catch (parseError) {
      logger.error('Failed to parse OpenAI description response as JSON:', responseContent, parseError);
      throw new ApiError(502, 'AI service returned a malformed response');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    logger.error('OpenAI description generation call failed:', error);
    throw new ApiError(503, `AI service unavailable: Description generation failed: ${error.message}`);
  }
};

module.exports = {
  generateDescription,
};
