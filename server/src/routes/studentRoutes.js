const express = require('express');
const studentController = require('../controllers/studentController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const { toggleStatusSchema } = require('../validators/instrumentValidators');
const {
  listStudentsQuerySchema,
  createStudentSchema,
  updateStudentSchema,
} = require('../validators/studentValidators');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listStudentsQuerySchema }), studentController.list);
router.get('/:id', validate({ params: idParamSchema }), studentController.getById);
router.post('/', validate({ body: createStudentSchema }), studentController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateStudentSchema }),
  studentController.update
);
router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  studentController.updateStatus
);

module.exports = router;

