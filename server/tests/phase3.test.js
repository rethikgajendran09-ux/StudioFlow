process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const createApp = require('../src/app');
const Batch = require('../src/models/Batch');
const SlotLock = require('../src/models/SlotLock');
const User = require('../src/models/User');
const Instrument = require('../src/models/Instrument');
const TeacherProfile = require('../src/models/TeacherProfile');
const StudentProfile = require('../src/models/StudentProfile');
const Room = require('../src/models/Room');
const StudentAvailability = require('../src/models/StudentAvailability');
const {
  isValidDateString,
  getDayOfWeekFromDate,
  buildIstDateRange,
  getHalfHourBuckets,
} = require('../src/utils/time');
const {
  validateBookingRules,
  buildResourceLockDocs,
  mapLockDuplicateError,
  isTransactionUnsupportedError,
  runWithTransaction,
  loadBookingContext,
  serializeTeacherBatch,
  serializeStudentBatch,
  createBatch,
  cancelBatch,
} = require('../src/services/batchService');
const {
  createBatchSchema,
  updateBatchSchema,
} = require('../src/validators/batchValidators');
const {
  upsertStudentAvailabilitySchema,
} = require('../src/validators/studentAvailabilityValidators');

let server;
let baseUrl;

before(async () => {
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

// Shared helper to construct a valid baseline booking context (2026-12-21 is a Monday, dayOfWeek = 1)
function makeBookingFixture(overrides = {}) {
  const instrumentId = new mongoose.Types.ObjectId();
  const teacherId = new mongoose.Types.ObjectId();
  const teacherUserId = new mongoose.Types.ObjectId();
  const roomId = new mongoose.Types.ObjectId();
  const s1Id = new mongoose.Types.ObjectId();
  const s1UserId = new mongoose.Types.ObjectId();
  const s2Id = new mongoose.Types.ObjectId();
  const s2UserId = new mongoose.Types.ObjectId();

  const instrument = { _id: instrumentId, name: 'Guitar', isActive: true };
  const teacherUser = { _id: teacherUserId, name: 'Aarav Menon', isActive: true };
  const teacher = {
    _id: teacherId,
    userId: teacherUserId,
    instruments: [instrumentId],
    workingDays: [1, 2, 3, 4, 5, 6],
    availabilitySlots: [
      { dayOfWeek: 1, startMinutes: 900, endMinutes: 1260 }, // Mon 3 PM – 9 PM
    ],
    maxBatchesPerDay: 2,
    maxStudentsPerDay: 4,
    isActive: true,
  };
  const room = {
    _id: roomId,
    name: 'Studio Room 1',
    capacity: 2,
    supportedInstruments: [instrumentId],
    operatingStartMinutes: 900,
    operatingEndMinutes: 1260,
    isActive: true,
  };
  const s1 = { _id: s1Id, userId: s1UserId, isActive: true };
  const s2 = { _id: s2Id, userId: s2UserId, isActive: true };
  const studentUsersById = new Map([
    [String(s1UserId), { _id: s1UserId, name: 'Riya Verma', isActive: true }],
    [String(s2UserId), { _id: s2UserId, name: 'Kabir Das', isActive: true }],
  ]);
  const studentAvailabilitiesById = new Map([
    [
      String(s1Id),
      {
        studentId: s1Id,
        preferredDays: [1, 3, 5],
        availabilitySlots: [{ dayOfWeek: 1, startMinutes: 900, endMinutes: 1140 }], // Mon 3-7 PM
      },
    ],
    [
      String(s2Id),
      {
        studentId: s2Id,
        preferredDays: [1, 2, 4],
        availabilitySlots: [{ dayOfWeek: 1, startMinutes: 960, endMinutes: 1200 }], // Mon 4-8 PM
      },
    ],
  ]);

  return {
    date: '2026-12-21', // Monday
    startMinutes: 960, // 4:00 PM
    endMinutes: 1020, // 5:00 PM
    instrument,
    teacher,
    teacherUser,
    room,
    students: [s1, s2],
    studentUsersById,
    studentAvailabilitiesById,
    existingBatchesOnDate: [],
    ...overrides,
  };
}

describe('Phase 3 IST time & lock helpers', () => {
  it('validates calendar dates and computes day-of-week & IST UTC ranges accurately', () => {
    assert.equal(isValidDateString('2026-12-21'), true);
    assert.equal(isValidDateString('2026-02-30'), false);
    assert.equal(isValidDateString('21-12-2026'), false);
    assert.equal(getDayOfWeekFromDate('2026-12-21'), 1); // Monday

    const { startsAt, endsAt } = buildIstDateRange('2026-12-21', 900, 960);
    // 15:00 IST == 09:30 UTC
    assert.equal(startsAt.toISOString(), '2026-12-21T09:30:00.000Z');
    assert.equal(endsAt.toISOString(), '2026-12-21T10:30:00.000Z');
  });

  it('expands 1-hour intervals into colliding 30-minute lock buckets', () => {
    const a = getHalfHourBuckets(900, 960); // 3:00–4:00 PM -> [900, 930]
    const b = getHalfHourBuckets(930, 990); // 3:30–4:30 PM -> [930, 960]
    const c = getHalfHourBuckets(960, 1020); // 4:00–5:00 PM -> [960, 990]
    assert.deepEqual(a, [900, 930]);
    assert.ok(a.some((bucket) => b.includes(bucket))); // partial overlap collides
    assert.equal(a.some((bucket) => c.includes(bucket)), false); // back-to-back allowed
  });

  it('builds unique SlotLock docs and maps duplicate key errors cleanly', () => {
    const batchId = new mongoose.Types.ObjectId();
    const docs = buildResourceLockDocs({
      batchId,
      date: '2026-12-21',
      startMinutes: 960,
      endMinutes: 1020,
      roomId: 'r1',
      teacherId: 't1',
      studentIds: ['s1', 's2'],
      quotaIndex: 0,
    });
    // 2 buckets * (1 room + 1 teacher + 2 students) + 1 quota = 9 locks
    assert.equal(docs.length, 9);

    assert.equal(
      mapLockDuplicateError({ code: 11000, keyValue: { key: 'room:r1:2026-12-21:960' } }).code,
      'ROOM_CONFLICT'
    );
    assert.equal(
      mapLockDuplicateError({ code: 11000, keyValue: { key: 'teacher_quota:t1:2026-12-21:1' } }).code,
      'TEACHER_DAILY_LIMIT'
    );
    assert.equal(
      mapLockDuplicateError({ code: 11000, keyValue: { key: 'teacher:t1:2026-12-21:960' } }).code,
      'TEACHER_CONFLICT'
    );
    assert.equal(
      mapLockDuplicateError({ code: 11000, keyValue: { key: 'student:s1:2026-12-21:960' } }).code,
      'STUDENT_CONFLICT'
    );
  });
});

describe('Phase 3 validators & Mongoose schemas', () => {
  it('validates Batch create/update payloads and rejects invalid hours or >2 students', () => {
    const id = () => new mongoose.Types.ObjectId().toString();
    const valid = createBatchSchema.safeParse({
      date: '2026-12-21',
      startMinutes: 960,
      instrumentId: id(),
      teacherId: id(),
      roomId: id(),
      studentIds: [id(), id()],
    });
    assert.equal(valid.success, true);

    // >2 students
    assert.equal(
      createBatchSchema.safeParse({
        date: '2026-12-21',
        startMinutes: 960,
        instrumentId: id(),
        teacherId: id(),
        roomId: id(),
        studentIds: [id(), id(), id()],
      }).success,
      false
    );

    // Before 3 PM
    assert.equal(
      createBatchSchema.safeParse({
        date: '2026-12-21',
        startMinutes: 840,
        instrumentId: id(),
        teacherId: id(),
        roomId: id(),
        studentIds: [id()],
      }).success,
      false
    );

    // Starts at 8:30 PM (would end at 9:30 PM)
    assert.equal(
      createBatchSchema.safeParse({
        date: '2026-12-21',
        startMinutes: 1230,
        instrumentId: id(),
        teacherId: id(),
        roomId: id(),
        studentIds: [id()],
      }).success,
      false
    );

    // Non-60-min explicit endMinutes
    assert.equal(
      createBatchSchema.safeParse({
        date: '2026-12-21',
        startMinutes: 960,
        endMinutes: 1050,
        instrumentId: id(),
        teacherId: id(),
        roomId: id(),
        studentIds: [id()],
      }).success,
      false
    );

    // Empty update rejected
    assert.equal(updateBatchSchema.safeParse({}).success, false);
  });

  it('rejects overlapping StudentAvailability slots and hours outside 3 PM – 9 PM', () => {
    const overlap = upsertStudentAvailabilitySchema.safeParse({
      preferredDays: [1, 3],
      availabilitySlots: [
        { dayOfWeek: 1, startMinutes: 960, endMinutes: 1080 },
        { dayOfWeek: 1, startMinutes: 1020, endMinutes: 1140 },
      ],
    });
    assert.equal(overlap.success, false);

    const early = upsertStudentAvailabilitySchema.safeParse({
      preferredDays: [1],
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 840, endMinutes: 960 }],
    });
    assert.equal(early.success, false);

    const valid = upsertStudentAvailabilitySchema.safeParse({
      preferredDays: [3, 1, 1],
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 960, endMinutes: 1140 }],
    });
    assert.equal(valid.success, true);
    assert.deepEqual(valid.data.preferredDays, [1, 3]);
  });

  it('validates Batch and StudentAvailability Mongoose models', async () => {
    const batch = new Batch({
      date: '2026-12-21',
      dayOfWeek: 1,
      startMinutes: 960,
      endMinutes: 1020,
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3600000),
      instrumentId: new mongoose.Types.ObjectId(),
      teacherId: new mongoose.Types.ObjectId(),
      teacherUserId: new mongoose.Types.ObjectId(),
      roomId: new mongoose.Types.ObjectId(),
      studentIds: [new mongoose.Types.ObjectId()],
      studentUserIds: [new mongoose.Types.ObjectId()],
    });
    await batch.validate();

    const avail = new StudentAvailability({
      studentId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      preferredDays: [1, 3, 5],
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 900, endMinutes: 1080 }],
    });
    await avail.validate();
  });
});

describe('Phase 3 scheduling business rules (validateBookingRules)', () => {
  it('accepts a valid 1-hour batch with 2 students', () => {
    const fx = makeBookingFixture();
    const result = validateBookingRules(fx);
    assert.equal(result.dayOfWeek, 1);
    assert.equal(result.maxBatches, 2);
  });

  it('rejects more than 2 students per batch', () => {
    const fx = makeBookingFixture();
    const s3 = { _id: new mongoose.Types.ObjectId(), userId: new mongoose.Types.ObjectId(), isActive: true };
    fx.students.push(s3);
    fx.studentUsersById.set(String(s3.userId), { _id: s3.userId, name: 'Third', isActive: true });
    assert.throws(
      () => validateBookingRules(fx),
      (err) => err.statusCode === 400 && err.code === 'INVALID_BATCH_SIZE'
    );
  });

  it('rejects operating-hour violations and non-60-min duration', () => {
    assert.throws(
      () => validateBookingRules(makeBookingFixture({ startMinutes: 840, endMinutes: 900 })),
      (err) => err.code === 'OUTSIDE_STUDIO_HOURS'
    );
    assert.throws(
      () => validateBookingRules(makeBookingFixture({ startMinutes: 1230, endMinutes: 1290 })),
      (err) => err.code === 'OUTSIDE_STUDIO_HOURS'
    );
    assert.throws(
      () => validateBookingRules(makeBookingFixture({ startMinutes: 960, endMinutes: 1050 })),
      (err) => err.code === 'INVALID_DURATION'
    );
  });

  it('rejects inactive instrument, teacher, room, or student', () => {
    const fx1 = makeBookingFixture();
    fx1.instrument.isActive = false;
    assert.throws(() => validateBookingRules(fx1), (err) => err.code === 'INSTRUMENT_INACTIVE');

    const fx2 = makeBookingFixture();
    fx2.teacher.isActive = false;
    assert.throws(() => validateBookingRules(fx2), (err) => err.code === 'TEACHER_INACTIVE');

    const fx3 = makeBookingFixture();
    fx3.room.isActive = false;
    assert.throws(() => validateBookingRules(fx3), (err) => err.code === 'ROOM_INACTIVE');

    const fx4 = makeBookingFixture();
    fx4.students[0].isActive = false;
    assert.throws(() => validateBookingRules(fx4), (err) => err.code === 'STUDENT_INACTIVE');
  });

  it('rejects teacher-instrument mismatch and room capacity/instrument mismatch', () => {
    const fx1 = makeBookingFixture();
    fx1.teacher.instruments = [new mongoose.Types.ObjectId()];
    assert.throws(
      () => validateBookingRules(fx1),
      (err) => err.code === 'TEACHER_INSTRUMENT_MISMATCH'
    );

    const fx2 = makeBookingFixture();
    fx2.room.capacity = 1;
    assert.throws(
      () => validateBookingRules(fx2),
      (err) => err.code === 'ROOM_CAPACITY_EXCEEDED'
    );

    const fx3 = makeBookingFixture();
    fx3.room.supportedInstruments = [new mongoose.Types.ObjectId()];
    assert.throws(
      () => validateBookingRules(fx3),
      (err) => err.code === 'ROOM_INSTRUMENT_MISMATCH'
    );
  });

  it('enforces teacher availability (working day & time slots)', () => {
    const fxDay = makeBookingFixture({ date: '2026-12-20' }); // Sunday (0)
    assert.throws(
      () => validateBookingRules(fxDay),
      (err) => err.code === 'TEACHER_UNAVAILABLE_DAY'
    );

    const fxSlot = makeBookingFixture();
    fxSlot.teacher.availabilitySlots = [{ dayOfWeek: 1, startMinutes: 1080, endMinutes: 1200 }];
    assert.throws(
      () => validateBookingRules(fxSlot),
      (err) => err.code === 'TEACHER_UNAVAILABLE_SLOT'
    );
  });

  it('enforces student availability (preferred days & time slots)', () => {
    const fxDay = makeBookingFixture({ date: '2026-12-22' }); // Tuesday (s1 prefers Mon/Wed/Fri)
    fxDay.teacher.availabilitySlots = [{ dayOfWeek: 2, startMinutes: 900, endMinutes: 1260 }];
    assert.throws(
      () => validateBookingRules(fxDay),
      (err) => err.code === 'STUDENT_UNAVAILABLE_DAY'
    );

    // 3:00–4:00 PM is outside s2's Mon 4–8 PM availability
    const fxSlot = makeBookingFixture({ startMinutes: 900, endMinutes: 960 });
    assert.throws(
      () => validateBookingRules(fxSlot),
      (err) => err.code === 'STUDENT_UNAVAILABLE_SLOT'
    );
  });

  it('rejects room, teacher, and student double-bookings (including partial overlap)', () => {
    const fxRoom = makeBookingFixture();
    fxRoom.existingBatchesOnDate = [
      {
        _id: new mongoose.Types.ObjectId(),
        status: 'scheduled',
        roomId: fxRoom.room._id,
        teacherId: new mongoose.Types.ObjectId(),
        studentIds: [new mongoose.Types.ObjectId()],
        startMinutes: 930, // 3:30–4:30 overlaps 4:00–5:00
        endMinutes: 990,
      },
    ];
    assert.throws(() => validateBookingRules(fxRoom), (err) => err.code === 'ROOM_CONFLICT');

    const fxTeacher = makeBookingFixture();
    fxTeacher.existingBatchesOnDate = [
      {
        _id: new mongoose.Types.ObjectId(),
        status: 'scheduled',
        roomId: new mongoose.Types.ObjectId(),
        teacherId: fxTeacher.teacher._id,
        studentIds: [new mongoose.Types.ObjectId()],
        startMinutes: 990, // 4:30–5:30 overlaps 4:00–5:00
        endMinutes: 1050,
      },
    ];
    assert.throws(() => validateBookingRules(fxTeacher), (err) => err.code === 'TEACHER_CONFLICT');

    const fxStudent = makeBookingFixture();
    fxStudent.existingBatchesOnDate = [
      {
        _id: new mongoose.Types.ObjectId(),
        status: 'scheduled',
        roomId: new mongoose.Types.ObjectId(),
        teacherId: new mongoose.Types.ObjectId(),
        studentIds: [fxStudent.students[1]._id],
        startMinutes: 960,
        endMinutes: 1020,
      },
    ];
    assert.throws(() => validateBookingRules(fxStudent), (err) => err.code === 'STUDENT_CONFLICT');
  });

  it('enforces teacher daily 2-batch limit and allows editing own batch without self-conflict', () => {
    const fx = makeBookingFixture({ startMinutes: 1080, endMinutes: 1140 }); // 6-7 PM
    fx.studentAvailabilitiesById.clear();
    const selfId = new mongoose.Types.ObjectId();
    fx.existingBatchesOnDate = [
      {
        _id: selfId,
        status: 'scheduled',
        roomId: new mongoose.Types.ObjectId(),
        teacherId: fx.teacher._id,
        studentIds: [new mongoose.Types.ObjectId()],
        startMinutes: 900,
        endMinutes: 960,
      },
      {
        _id: new mongoose.Types.ObjectId(),
        status: 'scheduled',
        roomId: new mongoose.Types.ObjectId(),
        teacherId: fx.teacher._id,
        studentIds: [new mongoose.Types.ObjectId()],
        startMinutes: 990,
        endMinutes: 1050,
      },
    ];

    assert.throws(() => validateBookingRules(fx), (err) => err.code === 'TEACHER_DAILY_LIMIT');

    // Editing one of the teacher's own two batches succeeds via excludeBatchId
    const ok = validateBookingRules({ ...fx, excludeBatchId: selfId });
    assert.equal(ok.dayOfWeek, 1);
  });

  it('preserves cancelled batch records and releases locks in cancelBatch', async (t) => {
    const batchId = new mongoose.Types.ObjectId();
    const batchDoc = {
      _id: batchId,
      status: 'scheduled',
      cancelledAt: null,
      cancelledBy: null,
      cancellationReason: '',
      updatedBy: null,
      save: async function save() {
        return this;
      },
    };

    const sessionMock = {
      withTransaction: async (fn) => fn(),
      endSession: async () => {},
    };
    t.mock.method(mongoose, 'startSession', async () => sessionMock);
    t.mock.method(Batch, 'findById', (id) => {
      if (String(id) === String(batchId)) {
        const res = Promise.resolve(batchDoc);
        res.populate = () => res;
        res.lean = async () => batchDoc;
        return res;
      }
      return null;
    });
    const deleteLockSpy = t.mock.method(SlotLock, 'deleteMany', async () => ({ deletedCount: 9 }));

    const result = await cancelBatch(String(batchId), 'Teacher sick leave', 'admin-id');
    assert.equal(result.status, 'cancelled');
    assert.equal(result.cancellationReason, 'Teacher sick leave');
    assert.ok(batchDoc.cancelledAt instanceof Date);
    assert.equal(deleteLockSpy.mock.callCount(), 1);
  });
});

describe('Phase 3 transaction & lock safety', () => {
  it('distinguishes standalone unsupported errors from replica-set protocol errors', () => {
    assert.equal(isTransactionUnsupportedError({ code: 20, message: 'IllegalOperation' }), true);
    assert.equal(
      isTransactionUnsupportedError({
        message: 'Transaction numbers are only allowed on a replica set member or mongos',
      }),
      true
    );
    assert.equal(
      isTransactionUnsupportedError({ message: 'This deployment does not support transactions' }),
      true
    );
    // Must NEVER swallow replica-set misuse / sharded-cluster txn number errors
    assert.equal(
      isTransactionUnsupportedError({
        message: 'Only servers in a sharded cluster can start a new transaction at the active transaction number',
      }),
      false
    );
  });

  it('uses active session when transactions are supported and does not fall back on conflicts', async (t) => {
    let ended = false;
    const fakeSession = {
      id: 'sess-1',
      withTransaction: async (fn) => fn(),
      endSession: async () => {
        ended = true;
      },
    };
    t.mock.method(mongoose, 'startSession', async () => fakeSession);

    const sessionsSeen = [];
    const out = await runWithTransaction(async (session) => {
      sessionsSeen.push(session);
      return 'ok';
    });
    assert.equal(out, 'ok');
    assert.deepEqual(sessionsSeen, [fakeSession]);
    assert.equal(ended, true);

    ended = false;
    const dupErr = Object.assign(new Error('dup'), {
      code: 11000,
      keyValue: { key: 'room:r1:2026-12-21:960' },
    });
    let calls = 0;
    await assert.rejects(
      () =>
        runWithTransaction(async () => {
          calls += 1;
          throw dupErr;
        }),
      (err) => err.statusCode === 409 && err.code === 'ROOM_CONFLICT'
    );
    assert.equal(calls, 1);
    assert.equal(ended, true);
  });

  it('falls back cleanly with null session ONLY when transactions are unsupported', async (t) => {
    let ended = false;
    const fakeSession = {
      withTransaction: async () => {
        throw Object.assign(
          new Error('Transaction numbers are only allowed on a replica set member or mongos'),
          { code: 20 }
        );
      },
      endSession: async () => {
        ended = true;
      },
    };
    t.mock.method(mongoose, 'startSession', async () => fakeSession);

    const seen = [];
    const res = await runWithTransaction(async (session) => {
      seen.push(session);
      return 'fallback-ok';
    });
    assert.equal(res, 'fallback-ok');
    assert.deepEqual(seen, [null]);
    assert.equal(ended, true);
  });

  it('executes loadBookingContext queries strictly sequentially inside a session', async (t) => {
    let inFlight = 0;
    let maxInFlight = 0;
    const trackLean = (value) => ({
      lean: async () => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight -= 1;
        return value;
      },
    });

    const instId = new mongoose.Types.ObjectId();
    const teacherId = new mongoose.Types.ObjectId();
    const teacherUserId = new mongoose.Types.ObjectId();
    const roomId = new mongoose.Types.ObjectId();
    const stuId = new mongoose.Types.ObjectId();
    const stuUserId = new mongoose.Types.ObjectId();

    t.mock.method(Instrument, 'findById', () => trackLean({ _id: instId, name: 'Guitar', isActive: true }));
    t.mock.method(TeacherProfile, 'findById', () =>
      trackLean({ _id: teacherId, userId: teacherUserId, instruments: [instId], isActive: true })
    );
    t.mock.method(User, 'findById', () => trackLean({ _id: teacherUserId, name: 'Teacher', isActive: true }));
    t.mock.method(Room, 'findById', () => trackLean({ _id: roomId, name: 'Room 1', isActive: true }));
    t.mock.method(StudentProfile, 'find', () => trackLean([{ _id: stuId, userId: stuUserId, isActive: true }]));
    t.mock.method(User, 'find', () => trackLean([{ _id: stuUserId, name: 'Student', isActive: true }]));
    t.mock.method(StudentAvailability, 'find', () => trackLean([]));
    t.mock.method(Batch, 'find', () => trackLean([]));

    const ctx = await loadBookingContext({
      instrumentId: instId,
      teacherId,
      roomId,
      studentIds: [stuId],
      date: '2026-12-21',
      session: { id: 'tx-session' },
    });

    assert.equal(maxInFlight, 1, 'Expected strictly sequential queries on transaction session');
    assert.equal(ctx.teacherUser.name, 'Teacher');
    assert.equal(ctx.studentUsersById.get(String(stuUserId)).name, 'Student');
  });

  it('releases acquired SlotLock docs when createBatch fails in non-transaction mode', async (t) => {
    const instId = new mongoose.Types.ObjectId();
    const teacherId = new mongoose.Types.ObjectId();
    const teacherUserId = new mongoose.Types.ObjectId();
    const roomId = new mongoose.Types.ObjectId();
    const stuId = new mongoose.Types.ObjectId();
    const stuUserId = new mongoose.Types.ObjectId();

    const fakeSession = {
      withTransaction: async () => {
        throw Object.assign(new Error('Transaction numbers are only allowed on a replica set member or mongos'), { code: 20 });
      },
      endSession: async () => {},
    };
    t.mock.method(mongoose, 'startSession', async () => fakeSession);
    t.mock.method(Instrument, 'findById', () => ({ lean: async () => ({ _id: instId, name: 'Guitar', isActive: true }) }));
    t.mock.method(TeacherProfile, 'findById', () => ({
      lean: async () => ({
        _id: teacherId,
        userId: teacherUserId,
        instruments: [instId],
        workingDays: [1],
        availabilitySlots: [],
        maxBatchesPerDay: 2,
        maxStudentsPerDay: 4,
        isActive: true,
      }),
    }));
    t.mock.method(User, 'findById', () => ({ lean: async () => ({ _id: teacherUserId, name: 'Teacher', isActive: true }) }));
    t.mock.method(Room, 'findById', () => ({
      lean: async () => ({
        _id: roomId,
        name: 'Room 1',
        capacity: 2,
        supportedInstruments: [],
        operatingStartMinutes: 900,
        operatingEndMinutes: 1260,
        isActive: true,
      }),
    }));
    t.mock.method(StudentProfile, 'find', () => ({ lean: async () => [{ _id: stuId, userId: stuUserId, isActive: true }] }));
    t.mock.method(User, 'find', () => ({ lean: async () => [{ _id: stuUserId, name: 'Student', isActive: true }] }));
    t.mock.method(StudentAvailability, 'find', () => ({ lean: async () => [] }));
    t.mock.method(Batch, 'find', () => ({ lean: async () => [] }));
    t.mock.method(SlotLock, 'find', () => ({ lean: async () => [] }));
    // Simulate partial lock collision on insertMany
    t.mock.method(SlotLock, 'insertMany', async () => {
      throw Object.assign(new Error('dup'), {
        code: 11000,
        keyValue: { key: `room:${roomId}:2026-12-21:960` },
      });
    });
    const cleanupSpy = t.mock.method(SlotLock, 'deleteMany', async () => ({ deletedCount: 2 }));

    await assert.rejects(
      () =>
        createBatch(
          {
            date: '2026-12-21',
            startMinutes: 960,
            instrumentId: String(instId),
            teacherId: String(teacherId),
            roomId: String(roomId),
            studentIds: [String(stuId)],
          },
          'admin-id'
        ),
      (err) => err.statusCode === 409 && err.code === 'ROOM_CONFLICT'
    );
    assert.equal(cleanupSpy.mock.callCount(), 1);
  });
});

describe('Phase 3 portal privacy & RBAC routes', () => {
  it('never leaks other students private details in serializeStudentBatch', () => {
    const batch = {
      _id: 'b1',
      date: '2026-12-21',
      dayOfWeek: 1,
      startMinutes: 960,
      endMinutes: 1020,
      status: 'scheduled',
      instrumentId: { _id: 'i1', name: 'Guitar', slug: 'guitar' },
      teacherId: { _id: 't1', userId: { name: 'Aarav Menon' }, specialization: 'Acoustic' },
      roomId: { _id: 'r1', name: 'Room 1', code: 'RM-101' },
      studentIds: [
        { _id: 's1', userId: { name: 'Secret Student 1', email: 's1@x.com', phone: '+91111' } },
        { _id: 's2', userId: { name: 'Secret Student 2', email: 's2@x.com', phone: '+91222' } },
      ],
    };

    const studentView = serializeStudentBatch(batch);
    assert.equal('students' in studentView, false);
    assert.equal('studentIds' in studentView, false);
    assert.equal(studentView.studentCount, 2);
    assert.equal(JSON.stringify(studentView).includes('Secret Student'), false);

    const teacherView = serializeTeacherBatch(batch);
    assert.equal(teacherView.students.length, 2);
    assert.equal('email' in teacherView.students[0], false);
    assert.equal('phone' in teacherView.students[0], false);
  });

  it('requires authentication for all Phase 3 batch, availability, and portal routes', async () => {
    const endpoints = [
      ['GET', '/api/v1/batches'],
      ['POST', '/api/v1/batches'],
      ['GET', `/api/v1/student-availability/${new mongoose.Types.ObjectId()}`],
      ['PUT', `/api/v1/student-availability/${new mongoose.Types.ObjectId()}`],
      ['GET', '/api/v1/portal/teacher/batches'],
      ['GET', '/api/v1/portal/teacher/availability'],
      ['GET', '/api/v1/portal/student/batches'],
      ['GET', '/api/v1/portal/student/availability'],
      ['PUT', '/api/v1/portal/student/availability'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' || method === 'PUT' ? JSON.stringify({}) : undefined,
      });
      const body = await res.json();
      assert.equal(res.status, 401, `Expected 401 for ${method} ${path}`);
      assert.equal(body.error.code, 'NO_TOKEN');
    }
  });
});

