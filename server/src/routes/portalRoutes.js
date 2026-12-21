const express = require('express');
const batchController = require('../controllers/batchController');
const studentAvailabilityController = require('../controllers/studentAvailabilityController');
const attendanceController = require('../controllers/attendanceController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { portalBatchesQuerySchema } = require('../validators/batchValidators');
const { upsertStudentAvailabilitySchema } = require('../validators/studentAvailabilityValidators');
const {
  batchIdParamSchema,
  saveBatchAttendanceSchema,
  teacherHistoryQuerySchema,
  studentAttendanceQuerySchema,
  summaryQuerySchema,
} = require('../validators/attendanceValidators');

const router = express.Router();

// Teacher self-service portal (strictly own records)
router.get(
  '/teacher/batches',
  authenticate,
  authorize(ROLES.TEACHER),
  validate({ query: portalBatchesQuerySchema }),
  batchController.listTeacherMine
);
router.get(
  '/teacher/availability',
  authenticate,
  authorize(ROLES.TEACHER),
  batchController.getTeacherAvailabilityMine
);
router.get(
  '/teacher/attendance/batch/:batchId',
  authenticate,
  authorize(ROLES.TEACHER),
  validate({ params: batchIdParamSchema }),
  attendanceController.getTeacherBatch
);
router.put(
  '/teacher/attendance/batch/:batchId',
  authenticate,
  authorize(ROLES.TEACHER),
  validate({ params: batchIdParamSchema, body: saveBatchAttendanceSchema }),
  attendanceController.saveTeacherBatch
);
router.get(
  '/teacher/attendance/history',
  authenticate,
  authorize(ROLES.TEACHER),
  validate({ query: teacherHistoryQuerySchema }),
  attendanceController.listTeacherHistory
);

// Student self-service portal (strictly own records & strict privacy)
router.get(
  '/student/batches',
  authenticate,
  authorize(ROLES.STUDENT),
  validate({ query: portalBatchesQuerySchema }),
  batchController.listStudentMine
);
router.get(
  '/student/availability',
  authenticate,
  authorize(ROLES.STUDENT),
  studentAvailabilityController.getMine
);
router.put(
  '/student/availability',
  authenticate,
  authorize(ROLES.STUDENT),
  validate({ body: upsertStudentAvailabilitySchema }),
  studentAvailabilityController.upsertMine
);
router.get(
  '/student/attendance',
  authenticate,
  authorize(ROLES.STUDENT),
  validate({ query: studentAttendanceQuerySchema }),
  attendanceController.listStudentMine
);
router.get(
  '/student/attendance/summary',
  authenticate,
  authorize(ROLES.STUDENT),
  validate({ query: summaryQuerySchema }),
  attendanceController.getStudentSummaryMine
);

module.exports = router;

