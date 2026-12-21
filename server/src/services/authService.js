const User = require('../models/User');
const TeacherProfile = require('../models/TeacherProfile');
const StudentProfile = require('../models/StudentProfile');
const AppError = require('../utils/AppError');
const { ROLES } = require('../config/constants');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/tokens');

async function getRoleProfile(user) {
  if (user.role === ROLES.TEACHER) {
    return TeacherProfile.findOne({ userId: user._id }).populate('instruments', 'name slug defaultDurationMinutes');
  }
  if (user.role === ROLES.STUDENT) {
    return StudentProfile.findOne({ userId: user._id });
  }
  return null;
}

async function login({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash +refreshTokenHash'
  );

  if (!user) {
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw AppError.forbidden(
      'This account has been deactivated. Please contact the studio admin.',
      'ACCOUNT_DISABLED'
    );
  }

  const isValid = await user.verifyPassword(password);
  if (!isValid) {
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.lastLoginAt = new Date();
  user.refreshTokenHash = hashToken(refreshToken);
  await user.save();

  const profile = await getRoleProfile(user);

  return {
    user: user.toJSON(),
    profile,
    accessToken,
    refreshToken,
  };
}

async function refreshSession(refreshToken) {
  if (!refreshToken) {
    throw AppError.unauthorized('Refresh token missing.', 'NO_REFRESH_TOKEN');
  }

  const payload = verifyRefreshToken(refreshToken);
  const user = await User.findById(payload.sub).select('+refreshTokenHash');

  if (!user || !user.isActive) {
    throw AppError.unauthorized('Account is inactive or no longer exists.', 'ACCOUNT_INACTIVE');
  }

  const incomingHash = hashToken(refreshToken);
  if (!user.refreshTokenHash || user.refreshTokenHash !== incomingHash) {
    // Possible token reuse: revoke stored hash
    user.refreshTokenHash = null;
    await user.save();
    throw AppError.unauthorized('Session expired or invalidated. Please sign in again.', 'INVALID_REFRESH_TOKEN');
  }

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashToken(newRefreshToken);
  await user.save();

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

async function logout(userId) {
  if (!userId) return;
  await User.findByIdAndUpdate(userId, { $set: { refreshTokenHash: null } });
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw AppError.unauthorized('Account is inactive or no longer exists.', 'ACCOUNT_INACTIVE');
  }
  const profile = await getRoleProfile(user);
  return {
    user: user.toJSON(),
    profile,
  };
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash +refreshTokenHash');
  if (!user || !user.isActive) {
    throw AppError.unauthorized('Account is inactive or no longer exists.', 'ACCOUNT_INACTIVE');
  }

  const isValid = await user.verifyPassword(currentPassword);
  if (!isValid) {
    throw AppError.badRequest('Current password is incorrect.', undefined, 'INVALID_CURRENT_PASSWORD');
  }

  user.passwordHash = await User.hashPassword(newPassword);
  // Invalidate existing refresh tokens after password change
  user.refreshTokenHash = null;
  await user.save();

  return true;
}

module.exports = {
  login,
  refreshSession,
  logout,
  getCurrentUser,
  changePassword,
};

