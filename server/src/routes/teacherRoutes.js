const express = require('express');
const teacherController = require('../controllers/teacherController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const { toggleStatusSchema } = require('../validators/instrumentValidators');
const {
  listTeachersQuerySchema,
  createTeacherSchema,
  updateTeacherSchema,
} = require('../validators/teacherValidators');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listTeachersQuerySchema }), teacherController.list);
router.get('/:id', validate({ params: idParamSchema }), teacherController.getById);
router.post('/', validate({ body: createTeacherSchema }), teacherController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateTeacherSchema }),
  teacherController.update
);
router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  teacherController.updateStatus
);

module.exports = router;

