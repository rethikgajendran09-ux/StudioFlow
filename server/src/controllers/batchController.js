const batchService = require('../services/batchService');
const TeacherProfile = require('../models/TeacherProfile');
const AppError = require('../utils/AppError');

async function list(req, res) {
  const batches = await batchService.listBatches(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { batches },
    meta: { count: batches.length },
  });
}

async function getById(req, res) {
  const batch = await batchService.getBatchById(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: { batch },
  });
}

async function create(req, res) {
  const batch = await batchService.createBatch(req.body, req.user._id);
  res.status(201).json({
    success: true,
    data: { batch },
  });
}

async function update(req, res) {
  const batch = await batchService.updateBatch(
    req.validatedParams.id,
    req.body,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data: { batch },
  });
}

async function cancel(req, res) {
  const batch = await batchService.cancelBatch(
    req.validatedParams.id,
    req.body?.reason || '',
    req.user._id
  );
  res.status(200).json({
    success: true,
    data: { batch },
  });
}

async function listTeacherMine(req, res) {
  const batches = await batchService.listTeacherBatches(req.user._id, req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { batches },
    meta: { count: batches.length },
  });
}

async function getTeacherAvailabilityMine(req, res) {
  const profile = await TeacherProfile.findOne({ userId: req.user._id })
    .populate('instruments', 'name slug isActive')
    .lean();
  if (!profile) {
    throw AppError.notFound('Teacher profile not found.', 'TEACHER_NOT_FOUND');
  }

  res.status(200).json({
    success: true,
    data: {
      availability: {
        teacherId: String(profile._id),
        workingDays: profile.workingDays || [],
        availabilitySlots: profile.availabilitySlots || [],
        maxBatchesPerDay: profile.maxBatchesPerDay,
        maxStudentsPerDay: profile.maxStudentsPerDay,
        instruments: profile.instruments || [],
      },
    },
  });
}

async function listStudentMine(req, res) {
  const batches = await batchService.listStudentBatches(req.user._id, req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { batches },
    meta: { count: batches.length },
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  cancel,
  listTeacherMine,
  getTeacherAvailabilityMine,
  listStudentMine,
};

