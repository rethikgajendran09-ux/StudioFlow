const attendanceService = require('../services/attendanceService');

// ---------- Teacher ----------

async function getTeacherBatch(req, res) {
  const data = await attendanceService.getTeacherBatchAttendance(
    req.validatedParams.batchId,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data,
  });
}

async function saveTeacherBatch(req, res) {
  const data = await attendanceService.saveTeacherBatchAttendance(
    req.validatedParams.batchId,
    req.body.records,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data,
  });
}

async function listTeacherHistory(req, res) {
  const records = await attendanceService.listTeacherAttendanceHistory(
    req.user._id,
    req.validatedQuery
  );
  res.status(200).json({
    success: true,
    data: { records },
    meta: { count: records.length },
  });
}

// ---------- Admin ----------

async function listAdmin(req, res) {
  const records = await attendanceService.listAdminAttendance(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { records },
    meta: { count: records.length },
  });
}

async function getAdminSummary(req, res) {
  const summary = await attendanceService.getMonthlyAttendanceSummary(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: summary,
  });
}

async function getAdminStudentDetail(req, res) {
  const detail = await attendanceService.getAdminStudentAttendanceDetail(
    req.validatedParams.studentId,
    req.validatedQuery
  );
  res.status(200).json({
    success: true,
    data: detail,
  });
}

async function correctAdmin(req, res) {
  const record = await attendanceService.correctAttendance(
    req.validatedParams.id,
    req.body,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data: { record },
  });
}

// ---------- Student ----------

async function listStudentMine(req, res) {
  const records = await attendanceService.listStudentAttendance(
    req.user._id,
    req.validatedQuery
  );
  res.status(200).json({
    success: true,
    data: { records },
    meta: { count: records.length },
  });
}

async function getStudentSummaryMine(req, res) {
  const summary = await attendanceService.getStudentMonthlySummary(
    req.user._id,
    req.validatedQuery
  );
  res.status(200).json({
    success: true,
    data: summary,
  });
}

module.exports = {
  getTeacherBatch,
  saveTeacherBatch,
  listTeacherHistory,
  listAdmin,
  getAdminSummary,
  getAdminStudentDetail,
  correctAdmin,
  listStudentMine,
  getStudentSummaryMine,
};

