const roomService = require('../services/roomService');

async function list(req, res) {
  const rooms = await roomService.listRooms(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { rooms },
    meta: { count: rooms.length },
  });
}

async function getById(req, res) {
  const room = await roomService.getRoomById(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: { room },
  });
}

async function create(req, res) {
  const room = await roomService.createRoom(req.body);
  res.status(201).json({
    success: true,
    data: { room },
  });
}

async function update(req, res) {
  const room = await roomService.updateRoom(req.validatedParams.id, req.body);
  res.status(200).json({
    success: true,
    data: { room },
  });
}

async function updateStatus(req, res) {
  const room = await roomService.setRoomStatus(req.validatedParams.id, req.body.isActive);
  res.status(200).json({
    success: true,
    data: { room },
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
};

