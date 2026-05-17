const ApiError = require('../utils/ApiError');

const validate = (schema) => {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const formattedErrors = result.error.errors.map((err) => ({
        field: err.path.join('.'),
        message: err.message,
      }));
      return next(new ApiError(422, 'Validation failed', formattedErrors));
    }
    // Set validated data back to req.body
    req.body = result.data;
    next();
  };
};

module.exports = validate;
