const studentAvailabilityService = require('../services/studentAvailabilityService');

async function getByStudentId(req, res) {
  const availability = await studentAvailabilityService.getByStudentProfileId(
    req.validatedParams.id
  );
  res.status(200).json({
    success: true,
    data: { availability },
  });
}

async function upsertByStudentId(req, res) {
  const availability = await studentAvailabilityService.upsertForStudentProfile(
    req.validatedParams.id,
    req.body,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data: { availability },
  });
}

async function getMine(req, res) {
  const availability = await studentAvailabilityService.getByUserId(req.user._id);
  res.status(200).json({
    success: true,
    data: { availability },
  });
}

async function upsertMine(req, res) {
  const availability = await studentAvailabilityService.upsertForUser(req.user._id, req.body);
  res.status(200).json({
    success: true,
    data: { availability },
  });
}

module.exports = {
  getByStudentId,
  upsertByStudentId,
  getMine,
  upsertMine,
};

