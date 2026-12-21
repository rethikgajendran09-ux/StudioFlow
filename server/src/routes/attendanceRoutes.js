const express = require('express');
const attendanceController = require('../controllers/attendanceController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const {
  studentIdParamSchema,
  adminAttendanceQuerySchema,
  summaryQuerySchema,
  correctAttendanceSchema,
} = require('../validators/attendanceValidators');

const router = express.Router();

// Admin-only attendance dashboard, summaries, student history & corrections
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: adminAttendanceQuerySchema }), attendanceController.listAdmin);
router.get('/summary', validate({ query: summaryQuerySchema }), attendanceController.getAdminSummary);
router.get(
  '/student/:studentId',
  validate({ params: studentIdParamSchema, query: adminAttendanceQuerySchema }),
  attendanceController.getAdminStudentDetail
);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: correctAttendanceSchema }),
  attendanceController.correctAdmin
);

module.exports = router;

