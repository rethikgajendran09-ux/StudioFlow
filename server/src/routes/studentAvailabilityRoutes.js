const express = require('express');
const studentAvailabilityController = require('../controllers/studentAvailabilityController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const { upsertStudentAvailabilitySchema } = require('../validators/studentAvailabilityValidators');

const router = express.Router();

// Admin management of any student's weekly availability
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/:id', validate({ params: idParamSchema }), studentAvailabilityController.getByStudentId);
router.put(
  '/:id',
  validate({ params: idParamSchema, body: upsertStudentAvailabilitySchema }),
  studentAvailabilityController.upsertByStudentId
);

module.exports = router;

