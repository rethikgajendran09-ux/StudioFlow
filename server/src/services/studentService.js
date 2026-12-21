const User = require('../models/User');
const StudentProfile = require('../models/StudentProfile');
const AppError = require('../utils/AppError');
const { ROLES } = require('../config/constants');
const { buildSearchRegex } = require('../utils/regex');

function serializeStudent(profile) {
  const obj = typeof profile.toJSON === 'function' ? profile.toJSON() : profile;
  const user = obj.userId && typeof obj.userId === 'object' ? obj.userId : null;
  return {
    _id: obj._id,
    userId: user ? user._id : obj.userId,
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    userIsActive: user?.isActive ?? obj.isActive,
    lastLoginAt: user?.lastLoginAt || null,
    guardianName: obj.guardianName || '',
    guardianPhone: obj.guardianPhone || '',
    smsOptIn: obj.smsOptIn ?? true,
    dateOfBirth: obj.dateOfBirth || null,
    address: obj.address || '',
    notes: obj.notes || '',
    joinedAt: obj.joinedAt,
    isActive: obj.isActive,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

async function listStudents({ search = '', status = 'all' } = {}) {
  const filter = {};
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;

  const profiles = await StudentProfile.find(filter)
    .populate('userId', 'name email phone isActive lastLoginAt')
    .sort({ createdAt: -1 })
    .lean();

  const regex = buildSearchRegex(search);
  const filtered = regex
    ? profiles.filter((p) => {
        const name = p.userId?.name || '';
        const email = p.userId?.email || '';
        const phone = p.userId?.phone || '';
        const guardianName = p.guardianName || '';
        const guardianPhone = p.guardianPhone || '';
        return (
          regex.test(name) ||
          regex.test(email) ||
          regex.test(phone) ||
          regex.test(guardianName) ||
          regex.test(guardianPhone)
        );
      })
    : profiles;

  return filtered
    .map(serializeStudent)
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getStudentById(id) {
  const profile = await StudentProfile.findById(id).populate(
    'userId',
    'name email phone isActive lastLoginAt'
  );
  if (!profile) {
    throw AppError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  }
  return serializeStudent(profile);
}

async function createStudent(payload) {
  const email = payload.email.trim().toLowerCase();
  const existingUser = await User.findOne({ email }).select('_id');
  if (existingUser) {
    throw AppError.conflict(
      'A user account with this email address already exists.',
      [{ path: 'email', message: 'Email address is already in use.' }],
      'DUPLICATE_EMAIL'
    );
  }

  const passwordHash = await User.hashPassword(payload.password);

  const user = await User.create({
    name: payload.name.trim(),
    email,
    phone: payload.phone.trim(),
    passwordHash,
    role: ROLES.STUDENT,
    isActive: true,
  });

  let profile;
  try {
    profile = await StudentProfile.create({
      userId: user._id,
      guardianName: payload.guardianName,
      guardianPhone: payload.guardianPhone,
      smsOptIn: payload.smsOptIn,
      dateOfBirth: payload.dateOfBirth ?? null,
      address: payload.address,
      notes: payload.notes,
      isActive: true,
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }

  return getStudentById(profile._id);
}

async function updateStudent(id, payload) {
  const profile = await StudentProfile.findById(id);
  if (!profile) {
    throw AppError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  }

  const user = await User.findById(profile.userId);
  if (!user) {
    throw AppError.notFound('Associated student user account not found.', 'USER_NOT_FOUND');
  }

  if (payload.email !== undefined) {
    const email = payload.email.trim().toLowerCase();
    const conflict = await User.findOne({ email, _id: { $ne: user._id } }).select('_id');
    if (conflict) {
      throw AppError.conflict(
        'Another account already uses this email address.',
        [{ path: 'email', message: 'Email address is already in use.' }],
        'DUPLICATE_EMAIL'
      );
    }
    user.email = email;
  }

  if (payload.name !== undefined) user.name = payload.name.trim();
  if (payload.phone !== undefined) user.phone = payload.phone.trim();
  if (payload.isActive !== undefined) {
    user.isActive = payload.isActive;
    profile.isActive = payload.isActive;
    if (!payload.isActive) {
      user.refreshTokenHash = null;
    }
  }

  if (payload.guardianName !== undefined) profile.guardianName = payload.guardianName;
  if (payload.guardianPhone !== undefined) {
    profile.guardianPhone = payload.guardianPhone === null ? undefined : payload.guardianPhone;
  }
  if (payload.smsOptIn !== undefined) profile.smsOptIn = payload.smsOptIn;
  if (payload.dateOfBirth !== undefined) profile.dateOfBirth = payload.dateOfBirth;
  if (payload.address !== undefined) profile.address = payload.address;
  if (payload.notes !== undefined) profile.notes = payload.notes;

  await user.save();
  await profile.save();

  return getStudentById(profile._id);
}

async function setStudentStatus(id, isActive) {
  return updateStudent(id, { isActive });
}

module.exports = {
  listStudents,
  getStudentById,
  createStudent,
  updateStudent,
  setStudentStatus,
};

