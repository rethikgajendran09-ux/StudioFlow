const express = require('express');
const roomController = require('../controllers/roomController');
const authenticate = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const { ROLES } = require('../config/constants');
const { idParamSchema } = require('../validators/commonValidators');
const { toggleStatusSchema } = require('../validators/instrumentValidators');
const {
  listRoomsQuerySchema,
  createRoomSchema,
  updateRoomSchema,
} = require('../validators/roomValidators');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/', validate({ query: listRoomsQuerySchema }), roomController.list);
router.get('/:id', validate({ params: idParamSchema }), roomController.getById);
router.post('/', validate({ body: createRoomSchema }), roomController.create);
router.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateRoomSchema }),
  roomController.update
);
router.patch(
  '/:id/status',
  validate({ params: idParamSchema, body: toggleStatusSchema }),
  roomController.updateStatus
);

module.exports = router;

