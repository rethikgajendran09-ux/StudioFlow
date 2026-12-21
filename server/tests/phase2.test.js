process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const createApp = require('../src/app');
const User = require('../src/models/User');
const Instrument = require('../src/models/Instrument');
const Room = require('../src/models/Room');
const TeacherProfile = require('../src/models/TeacherProfile');
const StudentProfile = require('../src/models/StudentProfile');
const instrumentService = require('../src/services/instrumentService');
const teacherService = require('../src/services/teacherService');
const studentService = require('../src/services/studentService');
const roomService = require('../src/services/roomService');
const { escapeRegex, buildSearchRegex } = require('../src/utils/regex');
const {
  createInstrumentSchema,
  updateInstrumentSchema,
} = require('../src/validators/instrumentValidators');
const {
  createTeacherSchema,
  updateTeacherSchema,
} = require('../src/validators/teacherValidators');
const {
  createStudentSchema,
  updateStudentSchema,
} = require('../src/validators/studentValidators');
const { createRoomSchema, updateRoomSchema } = require('../src/validators/roomValidators');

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

describe('Phase 2 helpers & validators', () => {
  it('escapes regex metacharacters safely for search queries', () => {
    assert.equal(escapeRegex('guitar (pro)+?.*'), 'guitar \\(pro\\)\\+\\?\\.\\*');
    assert.equal(buildSearchRegex('   '), null);
    assert.equal(buildSearchRegex('Violin').test('Classical violin'), true);
    assert.equal(buildSearchRegex('a+b').test('axxxb'), false);
  });

  it('validates instrument create & update payloads', () => {
    const valid = createInstrumentSchema.safeParse({
      name: 'Flute',
      description: 'Concert flute',
      defaultMonthlyFee: '2600',
      defaultDurationMinutes: '60',
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.defaultMonthlyFee, 2600);
    assert.equal(valid.data.classesPerMonth, 8);

    assert.equal(createInstrumentSchema.safeParse({ name: 'A', defaultMonthlyFee: -10 }).success, false);
    assert.equal(updateInstrumentSchema.safeParse({}).success, false);
  });

  it('validates teacher multi-instrument assignment & evening availability slots', () => {
    const id1 = new mongoose.Types.ObjectId().toString();
    const id2 = new mongoose.Types.ObjectId().toString();

    const valid = createTeacherSchema.safeParse({
      name: 'Riya Kapoor',
      email: 'RIYA@StudioFlow.local',
      phone: '+919876543210',
      password: 'Password123',
      instruments: [id1, id2, id1], // deduped
      workingDays: [5, 1, 3, 1], // deduped + sorted
      availabilitySlots: [
        { dayOfWeek: 1, startMinutes: 900, endMinutes: 1020 },
        { dayOfWeek: 1, startMinutes: 1080, endMinutes: 1200 },
      ],
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.email, 'riya@studioflow.local');
    assert.deepEqual(valid.data.instruments, [id1, id2]);
    assert.deepEqual(valid.data.workingDays, [1, 3, 5]);

    // Before 3:00 PM rejected
    const early = updateTeacherSchema.safeParse({
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 840, endMinutes: 960 }],
    });
    assert.equal(early.success, false);

    // Overlapping slots rejected
    const overlap = updateTeacherSchema.safeParse({
      availabilitySlots: [
        { dayOfWeek: 2, startMinutes: 960, endMinutes: 1080 },
        { dayOfWeek: 2, startMinutes: 1020, endMinutes: 1140 },
      ],
    });
    assert.equal(overlap.success, false);

    // Empty instruments rejected
    const noInst = updateTeacherSchema.safeParse({ instruments: [] });
    assert.equal(noInst.success, false);
  });

  it('validates student contact & optional guardian details', () => {
    const valid = createStudentSchema.safeParse({
      name: 'Arjun Rao',
      email: 'arjun@example.com',
      phone: '+919811122233',
      password: 'Password123',
      guardianName: 'Suresh Rao',
      guardianPhone: '',
      dateOfBirth: '2012-05-14',
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.guardianPhone, undefined);
    assert.ok(valid.data.dateOfBirth instanceof Date);

    const badGuardian = createStudentSchema.safeParse({
      name: 'Arjun Rao',
      email: 'arjun@example.com',
      phone: '+919811122233',
      password: 'Password123',
      guardianPhone: '123',
    });
    assert.equal(badGuardian.success, false);

    assert.equal(updateStudentSchema.safeParse({ guardianPhone: null }).success, true);
    assert.equal(updateStudentSchema.safeParse({}).success, false);
  });

  it('enforces room max capacity of 2 and 3 PM – 9 PM operating hours', () => {
    const valid = createRoomSchema.safeParse({
      name: 'Studio Room 6',
      code: 'rm-106',
      capacity: 2,
      operatingStartMinutes: 900,
      operatingEndMinutes: 1260,
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.code, 'RM-106');

    const overCap = createRoomSchema.safeParse({
      name: 'Big Hall',
      code: 'RM-200',
      capacity: 3,
    });
    assert.equal(overCap.success, false);

    const earlyOpen = createRoomSchema.safeParse({
      name: 'Morning Room',
      code: 'RM-201',
      operatingStartMinutes: 840,
    });
    assert.equal(earlyOpen.success, false);

    const badHours = updateRoomSchema.safeParse({
      operatingStartMinutes: 1140,
      operatingEndMinutes: 1080,
    });
    assert.equal(badHours.success, false);
  });

  it('validates TeacherProfile availabilitySlots schema directly', async () => {
    const bad = new TeacherProfile({
      userId: new mongoose.Types.ObjectId(),
      instruments: [new mongoose.Types.ObjectId()],
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 800, endMinutes: 960 }],
    });
    await assert.rejects(() => bad.validate(), /3:00 PM/);

    const good = new TeacherProfile({
      userId: new mongoose.Types.ObjectId(),
      instruments: [new mongoose.Types.ObjectId()],
      availabilitySlots: [{ dayOfWeek: 1, startMinutes: 960, endMinutes: 1080 }],
    });
    await good.validate();
  });
});

describe('Phase 2 service business rules', () => {
  it('blocks duplicate instrument creation with 409', async (t) => {
    t.mock.method(Instrument, 'findOne', async () => ({ _id: '1', name: 'Guitar' }));
    await assert.rejects(
      () => instrumentService.createInstrument({ name: 'Guitar', defaultMonthlyFee: 2500 }),
      (err) => err.statusCode === 409 && err.code === 'DUPLICATE_INSTRUMENT'
    );
  });

  it('prevents deleting an instrument assigned to teachers', async (t) => {
    const instId = new mongoose.Types.ObjectId();
    t.mock.method(Instrument, 'findById', async () => ({ _id: instId, name: 'Guitar' }));
    t.mock.method(TeacherProfile, 'countDocuments', async () => 2);
    t.mock.method(Room, 'countDocuments', async () => 1);
    const deleteSpy = t.mock.method(Instrument, 'findByIdAndDelete', async () => null);

    await assert.rejects(
      () => instrumentService.deleteInstrument(String(instId)),
      (err) =>
        err.statusCode === 409 &&
        err.code === 'INSTRUMENT_IN_USE' &&
        err.message.includes('2 teacher(s)')
    );
    assert.equal(deleteSpy.mock.callCount(), 0);
  });

  it('deletes an unused instrument and detaches it from rooms', async (t) => {
    const instId = new mongoose.Types.ObjectId();
    t.mock.method(Instrument, 'findById', async () => ({ _id: instId, name: 'Harp' }));
    t.mock.method(TeacherProfile, 'countDocuments', async () => 0);
    t.mock.method(Room, 'countDocuments', async () => 1);
    const roomUpdateSpy = t.mock.method(Room, 'updateMany', async () => ({ modifiedCount: 1 }));
    const deleteSpy = t.mock.method(Instrument, 'findByIdAndDelete', async () => ({ _id: instId }));

    const result = await instrumentService.deleteInstrument(String(instId));
    assert.equal(result.deletedId, String(instId));
    assert.equal(roomUpdateSpy.mock.callCount(), 1);
    assert.equal(deleteSpy.mock.callCount(), 1);
  });

  it('rejects duplicate email when creating teacher or student', async (t) => {
    t.mock.method(User, 'findOne', () => ({
      select: async () => ({ _id: new mongoose.Types.ObjectId() }),
    }));

    await assert.rejects(
      () =>
        teacherService.createTeacher({
          name: 'Dup Teacher',
          email: 'dup@studioflow.local',
          phone: '+919800000001',
          password: 'Password123',
          instruments: [new mongoose.Types.ObjectId().toString()],
        }),
      (err) => err.statusCode === 409 && err.code === 'DUPLICATE_EMAIL'
    );

    await assert.rejects(
      () =>
        studentService.createStudent({
          name: 'Dup Student',
          email: 'dup@studioflow.local',
          phone: '+919800000002',
          password: 'Password123',
        }),
      (err) => err.statusCode === 409 && err.code === 'DUPLICATE_EMAIL'
    );
  });

  it('rejects room capacity > 2 and duplicate room code in service layer', async (t) => {
    await assert.rejects(
      () => roomService.createRoom({ name: 'Hall', code: 'RM-999', capacity: 3 }),
      (err) => err.statusCode === 400 && err.code === 'CAPACITY_LIMIT_EXCEEDED'
    );

    t.mock.method(Room, 'findOne', async () => ({ _id: '1', code: 'RM-101', name: 'Room 1' }));
    await assert.rejects(
      () => roomService.createRoom({ name: 'New Room', code: 'RM-101', capacity: 2 }),
      (err) => err.statusCode === 409 && err.code === 'DUPLICATE_ROOM'
    );
  });

  it('revokes refresh tokens when deactivating a student account', async (t) => {
    const profileId = new mongoose.Types.ObjectId();
    const userDoc = {
      _id: new mongoose.Types.ObjectId(),
      isActive: true,
      refreshTokenHash: 'active-hash',
      save: async function save() {
        return this;
      },
    };
    const profileDoc = {
      _id: profileId,
      userId: userDoc._id,
      isActive: true,
      save: async function save() {
        return this;
      },
      toJSON: function toJSON() {
        return { _id: this._id, userId: userDoc, isActive: this.isActive };
      },
    };

    t.mock.method(StudentProfile, 'findById', (id) => {
      if (String(id) === String(profileId)) {
        const res = Promise.resolve(profileDoc);
        res.populate = async () => profileDoc;
        return res;
      }
      return null;
    });
    t.mock.method(User, 'findById', async () => userDoc);

    const updated = await studentService.setStudentStatus(String(profileId), false);
    assert.equal(updated.isActive, false);
    assert.equal(userDoc.isActive, false);
    assert.equal(userDoc.refreshTokenHash, null);
  });
});

describe('Phase 2 protected Admin routes', () => {
  it('requires authentication for all Phase 2 management endpoints', async () => {
    const endpoints = [
      ['GET', '/api/v1/instruments'],
      ['POST', '/api/v1/instruments'],
      ['GET', '/api/v1/teachers'],
      ['POST', '/api/v1/teachers'],
      ['GET', '/api/v1/students'],
      ['POST', '/api/v1/students'],
      ['GET', '/api/v1/rooms'],
      ['POST', '/api/v1/rooms'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'POST' ? JSON.stringify({}) : undefined,
      });
      const body = await res.json();
      assert.equal(res.status, 401, `Expected 401 for ${method} ${path}`);
      assert.equal(body.error.code, 'NO_TOKEN');
    }
  });
});

