const express = require('express');
const instrumentController = require('../controllers/instrumentController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const {
  listInstrumentsQuerySchema,
  createInstrumentSchema,
  updateInstrumentSchema,
  toggleStatusSchema,
} = require('../validators/instrumentValidators');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listInstrumentsQuerySchema }), instrumentController.list);
router.get('/:id', validate({ params: idParamSchema }), instrumentController.getById);
router.post('/', validate({ body: createInstrumentSchema }), instrumentController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateInstrumentSchema }),
  instrumentController.update
);
router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  instrumentController.updateStatus
);
router.delete('/:id', validate({ params: idParamSchema }), instrumentController.remove);

module.exports = router;

