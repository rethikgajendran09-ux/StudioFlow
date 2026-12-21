const mongoose = require('mongoose');
const Batch = require('../models/Batch');
const SlotLock = require('../models/SlotLock');
const User = require('../models/User');
const Instrument = require('../models/Instrument');
const TeacherProfile = require('../models/TeacherProfile');
const StudentProfile = require('../models/StudentProfile');
const Room = require('../models/Room');
const StudentAvailability = require('../models/StudentAvailability');
const AppError = require('../utils/AppError');
const { STUDIO_DEFAULTS } = require('../config/constants');
const {
  getDayLabel,
  getDayOfWeekFromDate,
  buildIstDateRange,
  isWithinStudioHours,
  getHalfHourBuckets,
  doesAvailabilityCover,
  minutesToTime12,
} = require('../utils/time');

const CLASS_DURATION = STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES;

function formatSlotText(startMinutes, endMinutes) {
  return `${minutesToTime12(startMinutes)} – ${minutesToTime12(endMinutes)}`;
}

/**
 * Pure domain validator covering all StudioFlow scheduling rules.
 * Exported directly so unit tests can assert every branch cleanly.
 */
function validateBookingRules({
  date,
  startMinutes,
  endMinutes,
  instrument,
  teacher,
  teacherUser,
  room,
  students,
  studentUsersById,
  studentAvailabilitiesById,
  existingBatchesOnDate,
  excludeBatchId = null,
}) {
  const dayOfWeek = getDayOfWeekFromDate(date);
  const dayName = getDayLabel(dayOfWeek);
  const timeRange = formatSlotText(startMinutes, endMinutes);

  // 1. Exact 1-hour duration & studio hours (3:00 PM – 9:00 PM)
  if (endMinutes - startMinutes !== CLASS_DURATION) {
    throw AppError.badRequest(
      'Each class must last exactly 1 hour (60 minutes).',
      undefined,
      'INVALID_DURATION'
    );
  }
  if (!isWithinStudioHours(startMinutes, endMinutes)) {
    throw AppError.badRequest(
      'Classes must be scheduled within studio operating hours (3:00 PM – 9:00 PM IST).',
      undefined,
      'OUTSIDE_STUDIO_HOURS'
    );
  }

  // 2. Maximum 2 students per batch
  const uniqueStudentIds = [...new Set(students.map((s) => String(s._id)))];
  if (uniqueStudentIds.length < 1 || uniqueStudentIds.length > STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH) {
    throw AppError.badRequest(
      'A batch must contain between 1 and 2 unique students.',
      undefined,
      'INVALID_BATCH_SIZE'
    );
  }

  // 3. Active entity checks
  if (!instrument || !instrument.isActive) {
    throw AppError.badRequest(
      'Selected instrument is inactive or does not exist.',
      undefined,
      'INSTRUMENT_INACTIVE'
    );
  }
  if (!teacher || !teacher.isActive || !teacherUser || !teacherUser.isActive) {
    throw AppError.badRequest(
      'Selected teacher is inactive and cannot be scheduled.',
      undefined,
      'TEACHER_INACTIVE'
    );
  }
  if (!room || !room.isActive) {
    throw AppError.badRequest(
      'Selected room is inactive and cannot be scheduled.',
      undefined,
      'ROOM_INACTIVE'
    );
  }

  for (const student of students) {
    const stuUser = studentUsersById.get(String(student.userId));
    if (!student.isActive || !stuUser || !stuUser.isActive) {
      const label = stuUser?.name || 'One of the selected students';
      throw AppError.badRequest(
        `${label} is inactive and cannot be scheduled.`,
        undefined,
        'STUDENT_INACTIVE'
      );
    }
  }

  // 4. Teacher assigned to selected instrument
  const teachesInstrument = (teacher.instruments || []).some(
    (id) => String(id) === String(instrument._id)
  );
  if (!teachesInstrument) {
    throw AppError.badRequest(
      `${teacherUser.name} is not assigned to teach ${instrument.name}.`,
      undefined,
      'TEACHER_INSTRUMENT_MISMATCH'
    );
  }

  // 5. Room capacity, hours & instrument compatibility
  if (room.capacity < uniqueStudentIds.length) {
    throw AppError.badRequest(
      `${room.name} allows a maximum of ${room.capacity} student(s).`,
      undefined,
      'ROOM_CAPACITY_EXCEEDED'
    );
  }
  if (startMinutes < room.operatingStartMinutes || endMinutes > room.operatingEndMinutes) {
    throw AppError.badRequest(
      `${room.name} operates only from ${formatSlotText(room.operatingStartMinutes, room.operatingEndMinutes)}.`,
      undefined,
      'ROOM_OUTSIDE_HOURS'
    );
  }
  if (
    Array.isArray(room.supportedInstruments) &&
    room.supportedInstruments.length > 0 &&
    !room.supportedInstruments.some((id) => String(id) === String(instrument._id))
  ) {
    throw AppError.badRequest(
      `${room.name} is not configured for ${instrument.name}.`,
      undefined,
      'ROOM_INSTRUMENT_MISMATCH'
    );
  }

  // 6. Teacher availability validation (working days + configured slots)
  const workingDays = teacher.workingDays || [];
  if (!workingDays.includes(dayOfWeek)) {
    throw AppError.conflict(
      `${teacherUser.name} does not work on ${dayName}.`,
      undefined,
      'TEACHER_UNAVAILABLE_DAY'
    );
  }
  if (Array.isArray(teacher.availabilitySlots) && teacher.availabilitySlots.length > 0) {
    if (!doesAvailabilityCover(teacher.availabilitySlots, dayOfWeek, startMinutes, endMinutes)) {
      throw AppError.conflict(
        `${timeRange} on ${dayName} is outside ${teacherUser.name}'s available time slots.`,
        undefined,
        'TEACHER_UNAVAILABLE_SLOT'
      );
    }
  }

  // 7. Student availability validation
  for (const student of students) {
    const stuUser = studentUsersById.get(String(student.userId));
    const stuName = stuUser?.name || 'Student';
    const availability = studentAvailabilitiesById.get(String(student._id));
    if (!availability) continue;

    if (
      Array.isArray(availability.preferredDays) &&
      availability.preferredDays.length > 0 &&
      !availability.preferredDays.includes(dayOfWeek)
    ) {
      throw AppError.conflict(
        `${stuName} is not available on ${dayName}.`,
        undefined,
        'STUDENT_UNAVAILABLE_DAY'
      );
    }
    if (
      Array.isArray(availability.availabilitySlots) &&
      availability.availabilitySlots.length > 0 &&
      !doesAvailabilityCover(availability.availabilitySlots, dayOfWeek, startMinutes, endMinutes)
    ) {
      throw AppError.conflict(
        `${timeRange} on ${dayName} is outside ${stuName}'s available time slots.`,
        undefined,
        'STUDENT_UNAVAILABLE_SLOT'
      );
    }
  }

  // Filter active scheduled batches on this date excluding current batch (for updates)
  const activeBatches = (existingBatchesOnDate || []).filter(
    (b) => b.status === 'scheduled' && (!excludeBatchId || String(b._id) !== String(excludeBatchId))
  );

  // 8. Room double-booking check
  const roomConflict = activeBatches.find(
    (b) =>
      String(b.roomId) === String(room._id) &&
      b.startMinutes < endMinutes &&
      b.endMinutes > startMinutes
  );
  if (roomConflict) {
    throw AppError.conflict(
      `${room.name} is already booked from ${formatSlotText(roomConflict.startMinutes, roomConflict.endMinutes)} on ${date}.`,
      undefined,
      'ROOM_CONFLICT'
    );
  }

  // 9. Teacher double-booking check & daily 2-batch / 4-student limits
  const teacherBatchesToday = activeBatches.filter(
    (b) => String(b.teacherId) === String(teacher._id)
  );
  const teacherOverlap = teacherBatchesToday.find(
    (b) => b.startMinutes < endMinutes && b.endMinutes > startMinutes
  );
  if (teacherOverlap) {
    throw AppError.conflict(
      `${teacherUser.name} already has a class from ${formatSlotText(teacherOverlap.startMinutes, teacherOverlap.endMinutes)} on ${date}.`,
      undefined,
      'TEACHER_CONFLICT'
    );
  }

  const maxBatches = Math.min(
    teacher.maxBatchesPerDay ?? STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY,
    STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY
  );
  if (teacherBatchesToday.length >= maxBatches) {
    throw AppError.conflict(
      `${teacherUser.name} has reached the daily limit of ${maxBatches} batches on ${date}.`,
      undefined,
      'TEACHER_DAILY_LIMIT'
    );
  }

  const maxStudentsPerDay = Math.min(
    teacher.maxStudentsPerDay ?? STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY,
    STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY
  );
  const existingStudentsCount = teacherBatchesToday.reduce(
    (sum, b) => sum + (Array.isArray(b.studentIds) ? b.studentIds.length : 0),
    0
  );
  if (existingStudentsCount + uniqueStudentIds.length > maxStudentsPerDay) {
    throw AppError.conflict(
      `Scheduling this batch would exceed ${teacherUser.name}'s daily limit of ${maxStudentsPerDay} students on ${date}.`,
      undefined,
      'TEACHER_STUDENT_LIMIT'
    );
  }

  // 10. Student double-booking check
  for (const student of students) {
    const stuUser = studentUsersById.get(String(student.userId));
    const stuName = stuUser?.name || 'Student';
    const stuConflict = activeBatches.find(
      (b) =>
        (b.studentIds || []).some((id) => String(id) === String(student._id)) &&
        b.startMinutes < endMinutes &&
        b.endMinutes > startMinutes
    );
    if (stuConflict) {
      throw AppError.conflict(
        `${stuName} already has a class from ${formatSlotText(stuConflict.startMinutes, stuConflict.endMinutes)} on ${date}.`,
        undefined,
        'STUDENT_CONFLICT'
      );
    }
  }

  return { dayOfWeek, maxBatches };
}

function buildResourceLockDocs({ batchId, date, startMinutes, endMinutes, roomId, teacherId, studentIds, quotaIndex }) {
  const buckets = getHalfHourBuckets(startMinutes, endMinutes);
  const docs = [];

  for (const bucket of buckets) {
    docs.push({
      key: `room:${roomId}:${date}:${bucket}`,
      batchId,
      resourceType: 'room',
      date,
    });
    docs.push({
      key: `teacher:${teacherId}:${date}:${bucket}`,
      batchId,
      resourceType: 'teacher',
      date,
    });
    for (const studentId of studentIds) {
      docs.push({
        key: `student:${studentId}:${date}:${bucket}`,
        batchId,
        resourceType: 'student',
        date,
      });
    }
  }

  docs.push({
    key: `teacher_quota:${teacherId}:${date}:${quotaIndex}`,
    batchId,
    resourceType: 'teacher_quota',
    date,
  });

  return docs;
}

async function pickTeacherQuotaIndex({ teacherId, date, maxBatches, excludeBatchId, session }) {
  const existingLocks = await SlotLock.find(
    {
      resourceType: 'teacher_quota',
      date,
      key: { $regex: `^teacher_quota:${teacherId}:${date}:` },
      ...(excludeBatchId ? { batchId: { $ne: excludeBatchId } } : {}),
    },
    'key',
    session ? { session } : {}
  ).lean();

  const used = new Set(existingLocks.map((doc) => Number(doc.key.split(':').pop())));
  for (let i = 0; i < maxBatches; i += 1) {
    if (!used.has(i)) return i;
  }
  throw AppError.conflict(
    `Teacher has reached the daily limit of ${maxBatches} batches on ${date}.`,
    undefined,
    'TEACHER_DAILY_LIMIT'
  );
}

function mapLockDuplicateError(err) {
  if (!err || err.code !== 11000) return err;
  const dupKey = String(err.keyValue?.key || '');
  if (dupKey.startsWith('room:')) {
    return AppError.conflict(
      'This room was just booked for an overlapping time slot. Please refresh and choose another slot.',
      undefined,
      'ROOM_CONFLICT'
    );
  }
  if (dupKey.startsWith('teacher_quota:')) {
    return AppError.conflict(
      'This teacher just reached the maximum daily limit of 2 batches.',
      undefined,
      'TEACHER_DAILY_LIMIT'
    );
  }
  if (dupKey.startsWith('teacher:')) {
    return AppError.conflict(
      'This teacher was just booked for an overlapping time slot. Please refresh and choose another slot.',
      undefined,
      'TEACHER_CONFLICT'
    );
  }
  if (dupKey.startsWith('student:')) {
    return AppError.conflict(
      'One of the selected students was just booked into an overlapping class.',
      undefined,
      'STUDENT_CONFLICT'
    );
  }
  return err;
}

function isTransactionUnsupportedError(err) {
  return (
    err?.code === 20 ||
    /Transaction numbers are only allowed on a replica set member or mongos|does not support transactions/i.test(
      err?.message || ''
    )
  );
}

async function runWithTransaction(workFn) {
  let session = null;
  let transactionAttempted = false;
  try {
    session = await mongoose.startSession();
    transactionAttempted = true;
    let result;
    await session.withTransaction(async () => {
      result = await workFn(session);
    });
    return result;
  } catch (err) {
    // Graceful fallback ONLY for standalone MongoDB deployments that do not support transactions.
    // Never mask replica-set transaction protocol errors.
    if (transactionAttempted && isTransactionUnsupportedError(err)) {
      try {
        return await workFn(null);
      } catch (fallbackErr) {
        throw mapLockDuplicateError(fallbackErr);
      }
    }
    throw mapLockDuplicateError(err);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

async function loadBookingContext({ instrumentId, teacherId, roomId, studentIds, date, session }) {
  const opts = session ? { session } : {};
  const uniqueStudentIds = [...new Set(studentIds.map(String))];

  // Execute queries strictly sequentially when sharing a MongoDB ClientSession:
  // MongoDB replica sets do not allow concurrent operations (Promise.all / parallel populate)
  // within the same active transaction.
  const instrument = await Instrument.findById(instrumentId, null, opts).lean();
  if (!instrument) {
    throw AppError.notFound('Selected instrument was not found.', 'INSTRUMENT_NOT_FOUND');
  }

  const teacher = await TeacherProfile.findById(teacherId, null, opts).lean();
  if (!teacher) {
    throw AppError.notFound('Selected teacher was not found.', 'TEACHER_NOT_FOUND');
  }

  const teacherUser = await User.findById(
    teacher.userId,
    'name email phone isActive',
    opts
  ).lean();

  const room = await Room.findById(roomId, null, opts).lean();
  if (!room) {
    throw AppError.notFound('Selected room was not found.', 'ROOM_NOT_FOUND');
  }

  const students = await StudentProfile.find(
    { _id: { $in: uniqueStudentIds } },
    null,
    opts
  ).lean();
  if (students.length !== uniqueStudentIds.length) {
    throw AppError.badRequest(
      'One or more selected students do not exist.',
      undefined,
      'STUDENT_NOT_FOUND'
    );
  }

  const studentUserIds = students.map((s) => s.userId);
  const studentUsers = await User.find(
    { _id: { $in: studentUserIds } },
    'name email phone isActive',
    opts
  ).lean();
  const studentUsersById = new Map(studentUsers.map((u) => [String(u._id), u]));

  const studentAvailDocs = await StudentAvailability.find(
    { studentId: { $in: uniqueStudentIds } },
    null,
    opts
  ).lean();
  const studentAvailabilitiesById = new Map(
    studentAvailDocs.map((doc) => [String(doc.studentId), doc])
  );

  const existingBatchesOnDate = await Batch.find({ date, status: 'scheduled' }, null, opts).lean();

  return {
    instrument,
    teacher,
    teacherUser,
    room,
    students,
    studentUsersById,
    studentAvailabilitiesById,
    existingBatchesOnDate,
  };
}

function serializeAdminBatch(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const teacher = obj.teacherId && typeof obj.teacherId === 'object' ? obj.teacherId : null;
  const teacherUser =
    teacher?.userId && typeof teacher.userId === 'object' ? teacher.userId : null;

  return {
    _id: obj._id,
    date: obj.date,
    dayOfWeek: obj.dayOfWeek,
    startMinutes: obj.startMinutes,
    endMinutes: obj.endMinutes,
    startsAt: obj.startsAt,
    endsAt: obj.endsAt,
    status: obj.status,
    notes: obj.notes || '',
    instrument:
      obj.instrumentId && typeof obj.instrumentId === 'object'
        ? { _id: obj.instrumentId._id, name: obj.instrumentId.name, slug: obj.instrumentId.slug }
        : { _id: obj.instrumentId },
    teacher: teacher
      ? {
          _id: teacher._id,
          userId: teacherUser?._id || teacher.userId,
          name: teacherUser?.name || '',
          email: teacherUser?.email || '',
          phone: teacherUser?.phone || '',
        }
      : { _id: obj.teacherId },
    room:
      obj.roomId && typeof obj.roomId === 'object'
        ? {
            _id: obj.roomId._id,
            name: obj.roomId.name,
            code: obj.roomId.code,
            capacity: obj.roomId.capacity,
          }
        : { _id: obj.roomId },
    students: (obj.studentIds || []).map((stu) => {
      if (!stu || typeof stu !== 'object') return { _id: stu };
      const stuUser = stu.userId && typeof stu.userId === 'object' ? stu.userId : null;
      return {
        _id: stu._id,
        userId: stuUser?._id || stu.userId,
        name: stuUser?.name || '',
        email: stuUser?.email || '',
        phone: stuUser?.phone || '',
      };
    }),
    cancelledAt: obj.cancelledAt || null,
    cancellationReason: obj.cancellationReason || '',
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function serializeTeacherBatch(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    _id: obj._id,
    date: obj.date,
    dayOfWeek: obj.dayOfWeek,
    startMinutes: obj.startMinutes,
    endMinutes: obj.endMinutes,
    startsAt: obj.startsAt,
    endsAt: obj.endsAt,
    status: obj.status,
    notes: obj.notes || '',
    instrument: obj.instrumentId
      ? { _id: obj.instrumentId._id, name: obj.instrumentId.name, slug: obj.instrumentId.slug }
      : null,
    room: obj.roomId
      ? { _id: obj.roomId._id, name: obj.roomId.name, code: obj.roomId.code }
      : null,
    // Minimal student class info only (no email/phone/guardian/address)
    students: (obj.studentIds || []).map((stu) => {
      const stuUser = stu?.userId && typeof stu.userId === 'object' ? stu.userId : null;
      return {
        _id: stu?._id,
        name: stuUser?.name || 'Student',
      };
    }),
    cancellationReason: obj.cancellationReason || '',
  };
}

function serializeStudentBatch(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const teacher = obj.teacherId && typeof obj.teacherId === 'object' ? obj.teacherId : null;
  const teacherUser =
    teacher?.userId && typeof teacher.userId === 'object' ? teacher.userId : null;

  return {
    _id: obj._id,
    date: obj.date,
    dayOfWeek: obj.dayOfWeek,
    startMinutes: obj.startMinutes,
    endMinutes: obj.endMinutes,
    startsAt: obj.startsAt,
    endsAt: obj.endsAt,
    status: obj.status,
    instrument: obj.instrumentId
      ? { _id: obj.instrumentId._id, name: obj.instrumentId.name, slug: obj.instrumentId.slug }
      : null,
    teacher: teacher
      ? {
          _id: teacher._id,
          name: teacherUser?.name || 'Teacher',
          specialization: teacher.specialization || '',
        }
      : null,
    room: obj.roomId
      ? { _id: obj.roomId._id, name: obj.roomId.name, code: obj.roomId.code }
      : null,
    // Privacy guard: NEVER return other students' names, emails, or contact details
    studentCount: Array.isArray(obj.studentIds) ? obj.studentIds.length : 1,
    cancellationReason: obj.cancellationReason || '',
  };
}

function buildDateFilter(query = {}) {
  const filter = {};
  if (query.date) {
    filter.date = query.date;
  } else if (query.from || query.to) {
    filter.date = {};
    if (query.from) filter.date.$gte = query.from;
    if (query.to) filter.date.$lte = query.to;
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  return filter;
}

function populateAdminBatchQuery(query) {
  return query
    .populate('instrumentId', 'name slug')
    .populate({
      path: 'teacherId',
      select: 'userId specialization',
      populate: { path: 'userId', select: 'name email phone' },
    })
    .populate('roomId', 'name code capacity')
    .populate({
      path: 'studentIds',
      select: 'userId',
      populate: { path: 'userId', select: 'name email phone' },
    });
}

async function listBatches(query = {}) {
  const filter = buildDateFilter(query);
  if (query.teacherId) filter.teacherId = query.teacherId;
  if (query.instrumentId) filter.instrumentId = query.instrumentId;
  if (query.roomId) filter.roomId = query.roomId;
  if (query.studentId) filter.studentIds = query.studentId;

  const docs = await populateAdminBatchQuery(
    Batch.find(filter).sort({ date: 1, startMinutes: 1, createdAt: 1 })
  ).lean();

  return docs.map(serializeAdminBatch);
}

async function getBatchById(id) {
  const doc = await populateAdminBatchQuery(Batch.findById(id)).lean();
  if (!doc) {
    throw AppError.notFound('Batch not found.', 'BATCH_NOT_FOUND');
  }
  return serializeAdminBatch(doc);
}

async function createBatch(payload, actorUserId) {
  const startMinutes = payload.startMinutes;
  const endMinutes = startMinutes + CLASS_DURATION;
  const { startsAt, endsAt } = buildIstDateRange(payload.date, startMinutes, endMinutes);

  const createdId = await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const ctx = await loadBookingContext({
      instrumentId: payload.instrumentId,
      teacherId: payload.teacherId,
      roomId: payload.roomId,
      studentIds: payload.studentIds,
      date: payload.date,
      session,
    });

    const { dayOfWeek, maxBatches } = validateBookingRules({
      date: payload.date,
      startMinutes,
      endMinutes,
      ...ctx,
    });

    const batchId = new mongoose.Types.ObjectId();
    const quotaIndex = await pickTeacherQuotaIndex({
      teacherId: ctx.teacher._id,
      date: payload.date,
      maxBatches,
      excludeBatchId: null,
      session,
    });

    const lockDocs = buildResourceLockDocs({
      batchId,
      date: payload.date,
      startMinutes,
      endMinutes,
      roomId: ctx.room._id,
      teacherId: ctx.teacher._id,
      studentIds: ctx.students.map((s) => s._id),
      quotaIndex,
    });

    try {
      await SlotLock.insertMany(lockDocs, opts);
      await Batch.create(
        [
          {
            _id: batchId,
            date: payload.date,
            dayOfWeek,
            startMinutes,
            endMinutes,
            startsAt,
            endsAt,
            instrumentId: ctx.instrument._id,
            teacherId: ctx.teacher._id,
            teacherUserId: ctx.teacherUser._id,
            roomId: ctx.room._id,
            studentIds: ctx.students.map((s) => s._id),
            studentUserIds: ctx.students.map((s) => s.userId),
            status: 'scheduled',
            notes: payload.notes || '',
            createdBy: actorUserId || null,
            updatedBy: actorUserId || null,
          },
        ],
        opts
      );
    } catch (err) {
      // In non-transaction mode, release ANY locks acquired (including partial insertMany)
      if (!session) {
        await SlotLock.deleteMany({ batchId }).catch(() => {});
      }
      throw err;
    }

    return batchId;
  });

  return getBatchById(createdId);
}

async function updateBatch(id, payload, actorUserId) {
  await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existing = await Batch.findById(id, null, opts);
    if (!existing) {
      throw AppError.notFound('Batch not found.', 'BATCH_NOT_FOUND');
    }
    if (existing.status === 'cancelled') {
      throw AppError.badRequest(
        'Cancelled batches cannot be edited. Create a new batch instead.',
        undefined,
        'BATCH_CANCELLED'
      );
    }

    const nextDate = payload.date ?? existing.date;
    const nextStart = payload.startMinutes ?? existing.startMinutes;
    const nextEnd = nextStart + CLASS_DURATION;
    const nextInstrumentId = payload.instrumentId ?? existing.instrumentId;
    const nextTeacherId = payload.teacherId ?? existing.teacherId;
    const nextRoomId = payload.roomId ?? existing.roomId;
    const nextStudentIds = payload.studentIds ?? existing.studentIds.map(String);
    const { startsAt, endsAt } = buildIstDateRange(nextDate, nextStart, nextEnd);

    const ctx = await loadBookingContext({
      instrumentId: nextInstrumentId,
      teacherId: nextTeacherId,
      roomId: nextRoomId,
      studentIds: nextStudentIds,
      date: nextDate,
      session,
    });

    const { dayOfWeek, maxBatches } = validateBookingRules({
      date: nextDate,
      startMinutes: nextStart,
      endMinutes: nextEnd,
      ...ctx,
      excludeBatchId: existing._id,
    });

    // Save old locks only needed for non-transaction rollback safety
    const previousLocks = session
      ? []
      : await SlotLock.find({ batchId: existing._id }).lean();

    await SlotLock.deleteMany({ batchId: existing._id }, opts);

    try {
      const quotaIndex = await pickTeacherQuotaIndex({
        teacherId: ctx.teacher._id,
        date: nextDate,
        maxBatches,
        excludeBatchId: existing._id,
        session,
      });

      const lockDocs = buildResourceLockDocs({
        batchId: existing._id,
        date: nextDate,
        startMinutes: nextStart,
        endMinutes: nextEnd,
        roomId: ctx.room._id,
        teacherId: ctx.teacher._id,
        studentIds: ctx.students.map((s) => s._id),
        quotaIndex,
      });

      await SlotLock.insertMany(lockDocs, opts);

      existing.date = nextDate;
      existing.dayOfWeek = dayOfWeek;
      existing.startMinutes = nextStart;
      existing.endMinutes = nextEnd;
      existing.startsAt = startsAt;
      existing.endsAt = endsAt;
      existing.instrumentId = ctx.instrument._id;
      existing.teacherId = ctx.teacher._id;
      existing.teacherUserId = ctx.teacherUser._id;
      existing.roomId = ctx.room._id;
      existing.studentIds = ctx.students.map((s) => s._id);
      existing.studentUserIds = ctx.students.map((s) => s.userId);
      if (payload.notes !== undefined) existing.notes = payload.notes;
      existing.updatedBy = actorUserId || null;

      await existing.save(opts);
    } catch (err) {
      if (!session && previousLocks.length > 0) {
        await SlotLock.deleteMany({ batchId: existing._id });
        await SlotLock.insertMany(
          previousLocks.map(({ key, batchId, resourceType, date }) => ({
            key,
            batchId,
            resourceType,
            date,
          }))
        ).catch(() => {});
      }
      throw err;
    }
  });

  return getBatchById(id);
}

async function cancelBatch(id, reason, actorUserId) {
  await runWithTransaction(async (session) => {
    const opts = session ? { session } : {};
    const existing = await Batch.findById(id, null, opts);
    if (!existing) {
      throw AppError.notFound('Batch not found.', 'BATCH_NOT_FOUND');
    }
    if (existing.status === 'cancelled') {
      throw AppError.badRequest('This batch is already cancelled.', undefined, 'ALREADY_CANCELLED');
    }

    existing.status = 'cancelled';
    existing.cancelledAt = new Date();
    existing.cancelledBy = actorUserId || null;
    existing.cancellationReason = reason || '';
    existing.updatedBy = actorUserId || null;
    await existing.save(opts);

    // Release locks so teacher, room, and students can be rebooked
    await SlotLock.deleteMany({ batchId: existing._id }, opts);
  });

  return getBatchById(id);
}

async function listTeacherBatches(teacherUserId, query = {}) {
  const filter = { ...buildDateFilter(query), teacherUserId };

  const docs = await Batch.find(filter)
    .populate('instrumentId', 'name slug')
    .populate('roomId', 'name code')
    .populate({
      path: 'studentIds',
      select: 'userId',
      populate: { path: 'userId', select: 'name' },
    })
    .sort({ date: 1, startMinutes: 1 })
    .lean();

  return docs.map(serializeTeacherBatch);
}

async function listStudentBatches(studentUserId, query = {}) {
  const filter = { ...buildDateFilter(query), studentUserIds: studentUserId };

  const docs = await Batch.find(filter)
    .populate('instrumentId', 'name slug')
    .populate({
      path: 'teacherId',
      select: 'userId specialization',
      populate: { path: 'userId', select: 'name' },
    })
    .populate('roomId', 'name code')
    .sort({ date: 1, startMinutes: 1 })
    .lean();

  return docs.map(serializeStudentBatch);
}

module.exports = {
  validateBookingRules,
  buildResourceLockDocs,
  mapLockDuplicateError,
  isTransactionUnsupportedError,
  runWithTransaction,
  loadBookingContext,
  serializeTeacherBatch,
  serializeStudentBatch,
  listBatches,
  getBatchById,
  createBatch,
  updateBatch,
  cancelBatch,
  listTeacherBatches,
  listStudentBatches,
};
