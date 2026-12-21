const authService = require('../services/authService');
const { REFRESH_COOKIE_NAME } = require('../config/constants');
const { setAuthCookies, clearAuthCookies } = require('../utils/tokens');

async function login(req, res) {
  const { user, profile, accessToken, refreshToken } = await authService.login(req.body);
  setAuthCookies(res, accessToken, refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user,
      profile,
    },
  });
}

async function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  const { user, accessToken, refreshToken } = await authService.refreshSession(token);
  setAuthCookies(res, accessToken, refreshToken);

  res.status(200).json({
    success: true,
    data: {
      user,
    },
  });
}

async function logout(req, res) {
  const userId = req.user?._id;
  await authService.logout(userId);
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    data: {
      message: 'Signed out successfully.',
    },
  });
}

async function me(req, res) {
  const { user, profile } = await authService.getCurrentUser(req.user._id);
  res.status(200).json({
    success: true,
    data: {
      user,
      profile,
    },
  });
}

async function changePassword(req, res) {
  await authService.changePassword(req.user._id, req.body);
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    data: {
      message: 'Password updated successfully. Please sign in again.',
    },
  });
}

module.exports = {
  login,
  refresh,
  logout,
  me,
  changePassword,
};

