const AppError = require('../utils/AppError');

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || 'root',
    message: issue.message,
  }));
}

function validate(schemas = {}) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        const result = schemas.params.safeParse(req.params);
        if (!result.success) {
          return next(
            AppError.badRequest(
              'Invalid route parameters.',
              formatZodIssues(result.error),
              'VALIDATION_ERROR'
            )
          );
        }
        req.validatedParams = result.data;
      }

      if (schemas.query) {
        const result = schemas.query.safeParse(req.query);
        if (!result.success) {
          return next(
            AppError.badRequest(
              'Invalid query parameters.',
              formatZodIssues(result.error),
              'VALIDATION_ERROR'
            )
          );
        }
        req.validatedQuery = result.data;
      }

      if (schemas.body) {
        const result = schemas.body.safeParse(req.body);
        if (!result.success) {
          return next(
            AppError.badRequest(
              'Validation failed. Please review your input.',
              formatZodIssues(result.error),
              'VALIDATION_ERROR'
            )
          );
        }
        req.body = result.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = validate;

