const Room = require('../models/Room');
const Instrument = require('../models/Instrument');
const AppError = require('../utils/AppError');
const { STUDIO_DEFAULTS } = require('../config/constants');
const { buildSearchRegex } = require('../utils/regex');

async function validateOptionalInstrumentIds(instrumentIds) {
  if (!instrumentIds || instrumentIds.length === 0) return [];
  const uniqueIds = [...new Set(instrumentIds.map(String))];
  const found = await Instrument.find({ _id: { $in: uniqueIds } }).select('_id').lean();
  if (found.length !== uniqueIds.length) {
    throw AppError.badRequest(
      'One or more selected instruments do not exist.',
      [{ path: 'supportedInstruments', message: 'Invalid instrument reference.' }],
      'INVALID_INSTRUMENT_REF'
    );
  }
  return found.map((doc) => doc._id);
}

async function listRooms({ search = '', status = 'all' } = {}) {
  const filter = {};
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;

  const regex = buildSearchRegex(search);
  if (regex) {
    filter.$or = [{ name: regex }, { code: regex }, { floor: regex }, { notes: regex }];
  }

  return Room.find(filter)
    .populate('supportedInstruments', 'name slug isActive')
    .sort({ code: 1 })
    .lean();
}

async function getRoomById(id) {
  const room = await Room.findById(id).populate('supportedInstruments', 'name slug isActive');
  if (!room) {
    throw AppError.notFound('Room not found.', 'ROOM_NOT_FOUND');
  }
  return room.toJSON();
}

async function createRoom(payload) {
  if (payload.capacity > STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH) {
    throw AppError.badRequest(
      'Maximum batch capacity is 2 students per room.',
      [{ path: 'capacity', message: 'Capacity cannot exceed 2 students.' }],
      'CAPACITY_LIMIT_EXCEEDED'
    );
  }

  const code = payload.code.trim().toUpperCase();
  const name = payload.name.trim();
  const existing = await Room.findOne({ $or: [{ code }, { name }] });
  if (existing) {
    const field = existing.code === code ? 'code' : 'name';
    throw AppError.conflict(
      field === 'code'
        ? `A room with code "${code}" already exists.`
        : `A room named "${name}" already exists.`,
      [{ path: field, message: `Room ${field} must be unique.` }],
      'DUPLICATE_ROOM'
    );
  }

  const supportedInstruments = await validateOptionalInstrumentIds(payload.supportedInstruments);

  const room = await Room.create({
    ...payload,
    name,
    code,
    supportedInstruments,
  });

  return getRoomById(room._id);
}

async function updateRoom(id, payload) {
  const room = await Room.findById(id);
  if (!room) {
    throw AppError.notFound('Room not found.', 'ROOM_NOT_FOUND');
  }

  if (
    payload.capacity !== undefined &&
    payload.capacity > STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH
  ) {
    throw AppError.badRequest(
      'Maximum batch capacity is 2 students per room.',
      [{ path: 'capacity', message: 'Capacity cannot exceed 2 students.' }],
      'CAPACITY_LIMIT_EXCEEDED'
    );
  }

  if (payload.name !== undefined) {
    const name = payload.name.trim();
    const conflict = await Room.findOne({ name, _id: { $ne: room._id } });
    if (conflict) {
      throw AppError.conflict(
        `A room named "${name}" already exists.`,
        [{ path: 'name', message: 'Room name must be unique.' }],
        'DUPLICATE_ROOM'
      );
    }
    room.name = name;
  }

  if (payload.code !== undefined) {
    const code = payload.code.trim().toUpperCase();
    const conflict = await Room.findOne({ code, _id: { $ne: room._id } });
    if (conflict) {
      throw AppError.conflict(
        `A room with code "${code}" already exists.`,
        [{ path: 'code', message: 'Room code must be unique.' }],
        'DUPLICATE_ROOM'
      );
    }
    room.code = code;
  }

  const nextStart =
    payload.operatingStartMinutes !== undefined
      ? payload.operatingStartMinutes
      : room.operatingStartMinutes;
  const nextEnd =
    payload.operatingEndMinutes !== undefined
      ? payload.operatingEndMinutes
      : room.operatingEndMinutes;
  if (nextEnd <= nextStart) {
    throw AppError.badRequest(
      'Closing time must be after opening time.',
      [{ path: 'operatingEndMinutes', message: 'Closing time must be after opening time.' }],
      'INVALID_HOURS'
    );
  }

  if (payload.capacity !== undefined) room.capacity = payload.capacity;
  if (payload.supportedInstruments !== undefined) {
    room.supportedInstruments = await validateOptionalInstrumentIds(payload.supportedInstruments);
  }
  if (payload.operatingStartMinutes !== undefined) {
    room.operatingStartMinutes = payload.operatingStartMinutes;
  }
  if (payload.operatingEndMinutes !== undefined) {
    room.operatingEndMinutes = payload.operatingEndMinutes;
  }
  if (payload.floor !== undefined) room.floor = payload.floor;
  if (payload.notes !== undefined) room.notes = payload.notes;
  if (payload.isActive !== undefined) room.isActive = payload.isActive;

  await room.save();
  return getRoomById(room._id);
}

async function setRoomStatus(id, isActive) {
  return updateRoom(id, { isActive });
}

module.exports = {
  listRooms,
  getRoomById,
  createRoom,
  updateRoom,
  setRoomStatus,
};

