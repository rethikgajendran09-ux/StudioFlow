const express = require('express');
const batchController = require('../controllers/batchController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const {
  listBatchesQuerySchema,
  createBatchSchema,
  updateBatchSchema,
  cancelBatchSchema,
} = require('../validators/batchValidators');

const router = express.Router();

// Admin-only full batch scheduling & management
router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listBatchesQuerySchema }), batchController.list);
router.get('/:id', validate({ params: idParamSchema }), batchController.getById);
router.post('/', validate({ body: createBatchSchema }), batchController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateBatchSchema }),
  batchController.update
);
router.patch(
  '/:id/cancel',
  validate({ params: idParamSchema, body: cancelBatchSchema }),
  batchController.cancel
);

module.exports = router;

