const ApiError = require('../utils/ApiError');

const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Unauthorized: User context missing'));
    }
    
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, 'Forbidden: insufficient role'));
    }
    
    next();
  };
};

module.exports = allowRoles;
