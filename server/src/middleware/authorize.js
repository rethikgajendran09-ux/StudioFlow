const AppError = require('../utils/AppError');

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(AppError.unauthorized('Authentication required.'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        AppError.forbidden(
          `Access denied. Requires role: ${allowedRoles.join(' or ')}.`,
          'INSUFFICIENT_ROLE'
        )
      );
    }

    return next();
  };
}

module.exports = authorize;

