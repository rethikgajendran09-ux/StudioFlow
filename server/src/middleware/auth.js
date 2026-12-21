const User = require('../models/User');
const AppError = require('../utils/AppError');
const { ACCESS_COOKIE_NAME } = require('../config/constants');
const { verifyAccessToken } = require('../utils/tokens');

function extractAccessToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[ACCESS_COOKIE_NAME]) {
    return req.cookies[ACCESS_COOKIE_NAME];
  }
  return null;
}

async function authenticate(req, _res, next) {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return next(AppError.unauthorized('Authentication required.', 'NO_TOKEN'));
    }

    const payload = verifyAccessToken(token);
    const user = await User.findById(payload.sub).select(
      '_id name email phone role isActive lastLoginAt'
    );

    if (!user || !user.isActive) {
      return next(
        AppError.unauthorized('Account is inactive or no longer exists.', 'ACCOUNT_INACTIVE')
      );
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = authenticate;

