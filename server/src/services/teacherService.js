const User = require('../models/User');
const Instrument = require('../models/Instrument');
const TeacherProfile = require('../models/TeacherProfile');
const AppError = require('../utils/AppError');
const { ROLES } = require('../config/constants');
const { buildSearchRegex } = require('../utils/regex');

async function validateInstrumentIdsExist(instrumentIds) {
  const uniqueIds = [...new Set(instrumentIds.map(String))];
  const found = await Instrument.find({ _id: { $in: uniqueIds } }).select('_id isActive').lean();
  if (found.length !== uniqueIds.length) {
    throw AppError.badRequest(
      'One or more selected instruments do not exist.',
      [{ path: 'instruments', message: 'Invalid instrument reference.' }],
      'INVALID_INSTRUMENT_REF'
    );
  }
  return found.map((doc) => doc._id);
}

function serializeTeacher(profile) {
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
    instruments: Array.isArray(obj.instruments) ? obj.instruments : [],
    specialization: obj.specialization || '',
    bio: obj.bio || '',
    experienceYears: obj.experienceYears ?? 0,
    workingDays: obj.workingDays || [],
    availabilitySlots: obj.availabilitySlots || [],
    maxBatchesPerDay: obj.maxBatchesPerDay,
    maxStudentsPerDay: obj.maxStudentsPerDay,
    joinedAt: obj.joinedAt,
    isActive: obj.isActive,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

async function listTeachers({ search = '', status = 'all', instrumentId } = {}) {
  const profileFilter = {};
  if (status === 'active') profileFilter.isActive = true;
  if (status === 'inactive') profileFilter.isActive = false;
  if (instrumentId) profileFilter.instruments = instrumentId;

  const profiles = await TeacherProfile.find(profileFilter)
    .populate('userId', 'name email phone isActive lastLoginAt')
    .populate('instruments', 'name slug isActive')
    .sort({ createdAt: -1 })
    .lean();

  const regex = buildSearchRegex(search);
  const filtered = regex
    ? profiles.filter((p) => {
        const name = p.userId?.name || '';
        const email = p.userId?.email || '';
        const phone = p.userId?.phone || '';
        const spec = p.specialization || '';
        const instNames = (p.instruments || []).map((i) => i.name).join(' ');
        return (
          regex.test(name) ||
          regex.test(email) ||
          regex.test(phone) ||
          regex.test(spec) ||
          regex.test(instNames)
        );
      })
    : profiles;

  return filtered
    .map(serializeTeacher)
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function getTeacherById(id) {
  const profile = await TeacherProfile.findById(id)
    .populate('userId', 'name email phone isActive lastLoginAt')
    .populate('instruments', 'name slug isActive');

  if (!profile) {
    throw AppError.notFound('Teacher not found.', 'TEACHER_NOT_FOUND');
  }
  return serializeTeacher(profile);
}

async function createTeacher(payload) {
  const email = payload.email.trim().toLowerCase();
  const existingUser = await User.findOne({ email }).select('_id');
  if (existingUser) {
    throw AppError.conflict(
      'A user account with this email address already exists.',
      [{ path: 'email', message: 'Email address is already in use.' }],
      'DUPLICATE_EMAIL'
    );
  }

  const validInstrumentIds = await validateInstrumentIdsExist(payload.instruments);
  const passwordHash = await User.hashPassword(payload.password);

  const user = await User.create({
    name: payload.name.trim(),
    email,
    phone: payload.phone.trim(),
    passwordHash,
    role: ROLES.TEACHER,
    isActive: true,
  });

  let profile;
  try {
    profile = await TeacherProfile.create({
      userId: user._id,
      instruments: validInstrumentIds,
      specialization: payload.specialization,
      bio: payload.bio,
      experienceYears: payload.experienceYears,
      workingDays: payload.workingDays,
      availabilitySlots: payload.availabilitySlots,
      maxBatchesPerDay: payload.maxBatchesPerDay,
      maxStudentsPerDay: payload.maxStudentsPerDay,
      isActive: true,
    });
  } catch (err) {
    await User.deleteOne({ _id: user._id });
    throw err;
  }

  return getTeacherById(profile._id);
}

async function updateTeacher(id, payload) {
  const profile = await TeacherProfile.findById(id);
  if (!profile) {
    throw AppError.notFound('Teacher not found.', 'TEACHER_NOT_FOUND');
  }

  const user = await User.findById(profile.userId);
  if (!user) {
    throw AppError.notFound('Associated teacher user account not found.', 'USER_NOT_FOUND');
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

  if (payload.instruments !== undefined) {
    profile.instruments = await validateInstrumentIdsExist(payload.instruments);
  }
  if (payload.specialization !== undefined) profile.specialization = payload.specialization;
  if (payload.bio !== undefined) profile.bio = payload.bio;
  if (payload.experienceYears !== undefined) profile.experienceYears = payload.experienceYears;
  if (payload.workingDays !== undefined) profile.workingDays = payload.workingDays;
  if (payload.availabilitySlots !== undefined) {
    profile.availabilitySlots = payload.availabilitySlots;
  }
  if (payload.maxBatchesPerDay !== undefined) profile.maxBatchesPerDay = payload.maxBatchesPerDay;
  if (payload.maxStudentsPerDay !== undefined) profile.maxStudentsPerDay = payload.maxStudentsPerDay;

  await user.save();
  await profile.save();

  return getTeacherById(profile._id);
}

async function setTeacherStatus(id, isActive) {
  return updateTeacher(id, { isActive });
}

module.exports = {
  listTeachers,
  getTeacherById,
  createTeacher,
  updateTeacher,
  setTeacherStatus,
};

