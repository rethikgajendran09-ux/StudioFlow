const StudentProfile = require('../models/StudentProfile');
const StudentAvailability = require('../models/StudentAvailability');
const AppError = require('../utils/AppError');

function defaultAvailabilityResponse(profile) {
  return {
    studentId: String(profile._id),
    userId: String(profile.userId),
    preferredDays: [1, 2, 3, 4, 5, 6],
    availabilitySlots: [],
    notes: '',
    isConfigured: false,
    updatedAt: null,
  };
}

function serializeAvailability(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    _id: obj._id,
    studentId: String(obj.studentId),
    userId: String(obj.userId),
    preferredDays: obj.preferredDays || [],
    availabilitySlots: obj.availabilitySlots || [],
    notes: obj.notes || '',
    isConfigured: true,
    updatedAt: obj.updatedAt || null,
  };
}

async function getByStudentProfileId(studentProfileId) {
  const profile = await StudentProfile.findById(studentProfileId).select('_id userId').lean();
  if (!profile) {
    throw AppError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  }

  const doc = await StudentAvailability.findOne({ studentId: profile._id }).lean();
  if (!doc) return defaultAvailabilityResponse(profile);
  return serializeAvailability(doc);
}

async function getByUserId(userId) {
  const profile = await StudentProfile.findOne({ userId }).select('_id userId').lean();
  if (!profile) {
    throw AppError.notFound('Student profile not found.', 'STUDENT_NOT_FOUND');
  }

  const doc = await StudentAvailability.findOne({ studentId: profile._id }).lean();
  if (!doc) return defaultAvailabilityResponse(profile);
  return serializeAvailability(doc);
}

async function upsertForStudentProfile(studentProfileId, payload, updatedByUserId) {
  const profile = await StudentProfile.findById(studentProfileId).select('_id userId').lean();
  if (!profile) {
    throw AppError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  }

  const doc = await StudentAvailability.findOneAndUpdate(
    { studentId: profile._id },
    {
      $set: {
        userId: profile.userId,
        preferredDays: payload.preferredDays,
        availabilitySlots: payload.availabilitySlots,
        notes: payload.notes || '',
        updatedBy: updatedByUserId || null,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return serializeAvailability(doc);
}

async function upsertForUser(userId, payload) {
  const profile = await StudentProfile.findOne({ userId }).select('_id userId').lean();
  if (!profile) {
    throw AppError.notFound('Student profile not found.', 'STUDENT_NOT_FOUND');
  }
  return upsertForStudentProfile(profile._id, payload, userId);
}

async function listAvailabilityByStudentIds(studentProfileIds) {
  if (!studentProfileIds || studentProfileIds.length === 0) return new Map();
  const docs = await StudentAvailability.find({
    studentId: { $in: studentProfileIds },
  }).lean();
  return new Map(docs.map((doc) => [String(doc.studentId), doc]));
}

module.exports = {
  getByStudentProfileId,
  getByUserId,
  upsertForStudentProfile,
  upsertForUser,
  listAvailabilityByStudentIds,
};

