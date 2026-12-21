const mongoose = require('mongoose');
const Instrument = require('../models/Instrument');
const TeacherProfile = require('../models/TeacherProfile');
const Room = require('../models/Room');
const AppError = require('../utils/AppError');
const { buildSearchRegex } = require('../utils/regex');

function toSlug(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function countUsageInOptionalCollection(collectionName, filter) {
  const db = mongoose.connection.db;
  if (!db) return 0;
  try {
    const existing = await db.listCollections({ name: collectionName }).toArray();
    if (existing.length === 0) return 0;
    return await db.collection(collectionName).countDocuments(filter);
  } catch {
    return 0;
  }
}

async function getInstrumentUsageCounts(instrumentId) {
  const objectId =
    instrumentId instanceof mongoose.Types.ObjectId
      ? instrumentId
      : new mongoose.Types.ObjectId(instrumentId);

  const [teachers, rooms, enrollments, batches, sessions] = await Promise.all([
    TeacherProfile.countDocuments({ instruments: objectId }),
    Room.countDocuments({ supportedInstruments: objectId }),
    countUsageInOptionalCollection('enrollments', { instrumentId: objectId }),
    countUsageInOptionalCollection('batches', { instrumentId: objectId }),
    countUsageInOptionalCollection('classsessions', { instrumentId: objectId }),
  ]);

  return {
    teachers,
    rooms,
    students: enrollments,
    classes: batches + sessions,
    totalBlocking: teachers + enrollments + batches + sessions,
  };
}

async function listInstruments({ search = '', status = 'all' } = {}) {
  const filter = {};
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;

  const regex = buildSearchRegex(search);
  if (regex) {
    filter.$or = [{ name: regex }, { description: regex }, { slug: regex }];
  }

  const [instruments, teacherCounts] = await Promise.all([
    Instrument.find(filter).sort({ name: 1 }).lean(),
    TeacherProfile.aggregate([
      { $unwind: '$instruments' },
      { $group: { _id: '$instruments', count: { $sum: 1 } } },
    ]),
  ]);

  const teacherCountMap = new Map(teacherCounts.map((row) => [String(row._id), row.count]));

  return instruments.map((inst) => ({
    ...inst,
    teacherCount: teacherCountMap.get(String(inst._id)) || 0,
  }));
}

async function getInstrumentById(id) {
  const instrument = await Instrument.findById(id);
  if (!instrument) {
    throw AppError.notFound('Instrument not found.', 'INSTRUMENT_NOT_FOUND');
  }
  const usage = await getInstrumentUsageCounts(instrument._id);
  return {
    ...instrument.toJSON(),
    usage,
  };
}

async function createInstrument(payload) {
  const slug = toSlug(payload.name);
  const existing = await Instrument.findOne({ $or: [{ slug }, { name: payload.name.trim() }] });
  if (existing) {
    throw AppError.conflict(
      `An instrument named "${existing.name}" already exists.`,
      [{ path: 'name', message: 'Instrument name must be unique.' }],
      'DUPLICATE_INSTRUMENT'
    );
  }

  const instrument = await Instrument.create({
    ...payload,
    slug,
  });
  return instrument.toJSON();
}

async function updateInstrument(id, payload) {
  const instrument = await Instrument.findById(id);
  if (!instrument) {
    throw AppError.notFound('Instrument not found.', 'INSTRUMENT_NOT_FOUND');
  }

  if (payload.name !== undefined) {
    const nextSlug = toSlug(payload.name);
    const conflict = await Instrument.findOne({
      _id: { $ne: instrument._id },
      $or: [{ slug: nextSlug }, { name: payload.name.trim() }],
    });
    if (conflict) {
      throw AppError.conflict(
        `An instrument named "${conflict.name}" already exists.`,
        [{ path: 'name', message: 'Instrument name must be unique.' }],
        'DUPLICATE_INSTRUMENT'
      );
    }
    instrument.name = payload.name.trim();
    instrument.slug = nextSlug;
  }

  if (payload.description !== undefined) instrument.description = payload.description;
  if (payload.defaultMonthlyFee !== undefined) {
    instrument.defaultMonthlyFee = payload.defaultMonthlyFee;
  }
  if (payload.defaultDurationMinutes !== undefined) {
    instrument.defaultDurationMinutes = payload.defaultDurationMinutes;
  }
  if (payload.classesPerMonth !== undefined) instrument.classesPerMonth = payload.classesPerMonth;
  if (payload.isActive !== undefined) instrument.isActive = payload.isActive;

  await instrument.save();
  return instrument.toJSON();
}

async function setInstrumentStatus(id, isActive) {
  const instrument = await Instrument.findById(id);
  if (!instrument) {
    throw AppError.notFound('Instrument not found.', 'INSTRUMENT_NOT_FOUND');
  }
  instrument.isActive = isActive;
  await instrument.save();
  return instrument.toJSON();
}

async function deleteInstrument(id) {
  const instrument = await Instrument.findById(id);
  if (!instrument) {
    throw AppError.notFound('Instrument not found.', 'INSTRUMENT_NOT_FOUND');
  }

  const usage = await getInstrumentUsageCounts(instrument._id);
  if (usage.totalBlocking > 0) {
    const reasons = [];
    if (usage.teachers > 0) reasons.push(`${usage.teachers} teacher(s)`);
    if (usage.students > 0) reasons.push(`${usage.students} student enrollment(s)`);
    if (usage.classes > 0) reasons.push(`${usage.classes} class/batch record(s)`);

    throw AppError.conflict(
      `Cannot delete "${instrument.name}" because it is currently assigned to ${reasons.join(', ')}. Deactivate it instead.`,
      { usage },
      'INSTRUMENT_IN_USE'
    );
  }

  // Detach from any rooms' supportedInstruments list before deleting
  if (usage.rooms > 0) {
    await Room.updateMany(
      { supportedInstruments: instrument._id },
      { $pull: { supportedInstruments: instrument._id } }
    );
  }

  await Instrument.findByIdAndDelete(instrument._id);
  return { deletedId: String(instrument._id), name: instrument.name };
}

module.exports = {
  getInstrumentUsageCounts,
  listInstruments,
  getInstrumentById,
  createInstrument,
  updateInstrument,
  setInstrumentStatus,
  deleteInstrument,
};

