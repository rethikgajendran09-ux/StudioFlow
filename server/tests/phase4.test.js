process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const createApp = require('../src/app');
const Attendance = require('../src/models/Attendance');
const Batch = require('../src/models/Batch');
const {
  isValidMonthKey,
  getMonthDateBounds,
  isFutureClass,
} = require('../src/utils/time');
const {
  checkBatchAttendanceEligibility,
  computeClassTrackingSummary,
  serializeTeacherAttendance,
  serializeStudentAttendance,
  saveTeacherBatchAttendance,
  correctAttendance,
} = require('../src/services/attendanceService');
const {
  saveBatchAttendanceSchema,
  correctAttendanceSchema,
} = require('../src/validators/attendanceValidators');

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

describe('Phase 4 model, unique index & time helpers', () => {
  it('validates monthKey helpers and IST future-class detection', () => {
    assert.equal(isValidMonthKey('2026-12'), true);
    assert.equal(isValidMonthKey('2026-13'), false);
    assert.deepEqual(getMonthDateBounds('2026-02'), { from: '2026-02-01', to: '2026-02-28' });
    assert.deepEqual(getMonthDateBounds('2026-12'), { from: '2026-12-01', to: '2026-12-31' });

    // 2026-12-21 16:00 IST == 2026-12-21T10:30:00Z
    const beforeStart = new Date('2026-12-21T10:29:00Z');
    const afterStart = new Date('2026-12-21T10:31:00Z');
    assert.equal(isFutureClass('2026-12-21', 960, beforeStart), true);
    assert.equal(isFutureClass('2026-12-21', 960, afterStart), false);
    assert.equal(isFutureClass('2026-12-22', 900, afterStart), true);
  });

  it('auto-derives monthKey from classDate and enforces unique (studentId, batchId, classDate) index', async () => {
    const doc = new Attendance({
      batchId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      studentUserId: new mongoose.Types.ObjectId(),
      teacherId: new mongoose.Types.ObjectId(),
      teacherUserId: new mongoose.Types.ObjectId(),
      instrumentId: new mongoose.Types.ObjectId(),
      classDate: '2026-12-21',
      status: 'present',
      markedBy: new mongoose.Types.ObjectId(),
    });
    await doc.validate();
    assert.equal(doc.monthKey, '2026-12');

    const bad = new Attendance({
      batchId: new mongoose.Types.ObjectId(),
      studentId: new mongoose.Types.ObjectId(),
      studentUserId: new mongoose.Types.ObjectId(),
      teacherId: new mongoose.Types.ObjectId(),
      teacherUserId: new mongoose.Types.ObjectId(),
      instrumentId: new mongoose.Types.ObjectId(),
      classDate: '2026-12-21',
      status: 'excused', // not allowed in Phase 4
      markedBy: new mongoose.Types.ObjectId(),
    });
    await assert.rejects(() => bad.validate(), /present, absent, or late/);

    const indexes = Attendance.schema.indexes();
    const hasUniqueTriple = indexes.some(
      ([fields, opts]) =>
        fields.studentId === 1 &&
        fields.batchId === 1 &&
        fields.classDate === 1 &&
        opts?.unique === true
    );
    assert.equal(hasUniqueTriple, true);
  });

  it('rejects duplicate student entries in a single attendance submission', () => {
    const sid = new mongoose.Types.ObjectId().toString();
    const dup = saveBatchAttendanceSchema.safeParse({
      records: [
        { studentId: sid, status: 'present' },
        { studentId: sid, status: 'absent' },
      ],
    });
    assert.equal(dup.success, false);

    const valid = correctAttendanceSchema.safeParse({
      status: 'late',
      correctionReason: 'Student arrived 10 mins late',
    });
    assert.equal(valid.success, true);
  });
});

describe('Phase 4 teacher eligibility, submission & update rules', () => {
  it('blocks unauthorized teacher access, cancelled batches, and future classes', () => {
    const ownerId = new mongoose.Types.ObjectId();
    const otherId = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-21T12:00:00Z'); // 5:30 PM IST

    const baseBatch = {
      _id: new mongoose.Types.ObjectId(),
      teacherUserId: ownerId,
      date: '2026-12-21',
      startMinutes: 960, // 4:00 PM IST (already started)
      status: 'scheduled',
    };

    assert.throws(
      () => checkBatchAttendanceEligibility(baseBatch, otherId, now),
      (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_BATCH'
    );

    const cancelled = checkBatchAttendanceEligibility({ ...baseBatch, status: 'cancelled' }, ownerId, now);
    assert.equal(cancelled.canMark, false);
    assert.equal(cancelled.code, 'BATCH_CANCELLED');

    const future = checkBatchAttendanceEligibility({ ...baseBatch, date: '2026-12-22' }, ownerId, now);
    assert.equal(future.canMark, false);
    assert.equal(future.code, 'FUTURE_CLASS');

    const eligible = checkBatchAttendanceEligibility(baseBatch, ownerId, now);
    assert.equal(eligible.canMark, true);
  });

  it('submits and updates attendance via idempotent upsert and blocks students not in batch', async (t) => {
    const batchId = new mongoose.Types.ObjectId();
    const teacherId = new mongoose.Types.ObjectId();
    const teacherUserId = new mongoose.Types.ObjectId();
    const instId = new mongoose.Types.ObjectId();
    const roomId = new mongoose.Types.ObjectId();
    const s1 = new mongoose.Types.ObjectId();
    const s1User = new mongoose.Types.ObjectId();
    const outsider = new mongoose.Types.ObjectId();
    const now = new Date('2026-12-21T12:00:00Z');

    const batchDoc = {
      _id: batchId,
      date: '2026-12-21',
      startMinutes: 960,
      endMinutes: 1020,
      status: 'scheduled',
      teacherId,
      teacherUserId,
      instrumentId: instId,
      roomId,
      studentIds: [s1],
      studentUserIds: [s1User],
    };

    const stored = new Map();

    t.mock.method(Batch, 'findById', () => {
      const populatedBatch = {
        ...batchDoc,
        instrumentId: { _id: instId, name: 'Guitar' },
        roomId: { _id: roomId, name: 'Room 1', code: 'RM-101' },
        studentIds: [{ _id: s1, userId: { _id: s1User, name: 'Riya Verma' } }],
      };
      const chain = {
        populate: () => chain,
        lean: async () => (chain._populated ? populatedBatch : batchDoc),
        _populated: false,
      };
      chain.populate = () => {
        chain._populated = true;
        return chain;
      };
      return chain;
    });

    const upsertSpy = t.mock.method(Attendance, 'findOneAndUpdate', async (filter, update) => {
      const key = `${filter.studentId}:${filter.batchId}:${filter.classDate}`;
      const existing = stored.get(key) || { _id: new mongoose.Types.ObjectId() };
      const next = { ...existing, ...filter, ...update.$setOnInsert, ...update.$set };
      stored.set(key, next);
      return next;
    });

    t.mock.method(Attendance, 'find', () => ({
      lean: async () => Array.from(stored.values()),
    }));

    // Reject student not assigned to batch
    await assert.rejects(
      () =>
        saveTeacherBatchAttendance(
          String(batchId),
          [{ studentId: String(outsider), status: 'present' }],
          teacherUserId,
          now
        ),
      (err) => err.statusCode === 400 && err.code === 'STUDENT_NOT_IN_BATCH'
    );

    // First save (present)
    const first = await saveTeacherBatchAttendance(
      String(batchId),
      [{ studentId: String(s1), status: 'present', notes: 'Good rhythm' }],
      teacherUserId,
      now
    );
    assert.equal(first.roster[0].status, 'present');
    assert.equal(stored.size, 1);

    // Update save (late) — still only 1 record (no duplicate!)
    const updated = await saveTeacherBatchAttendance(
      String(batchId),
      [{ studentId: String(s1), status: 'late', notes: 'Arrived 10 min late' }],
      teacherUserId,
      now
    );
    assert.equal(updated.roster[0].status, 'late');
    assert.equal(stored.size, 1);
    assert.equal(upsertSpy.mock.callCount(), 2);
  });
});

describe('Phase 4 Admin correction, summaries & privacy', () => {
  it('computes monthly class tracking accurately (no double counts, no cancelled scheduled, no future conducted, history preserved)', () => {
    const stuId = new mongoose.Types.ObjectId();
    const instId = new mongoose.Types.ObjectId();
    const b1 = new mongoose.Types.ObjectId();
    const b2 = new mongoose.Types.ObjectId();
    const b3 = new mongoose.Types.ObjectId();
    const bCancelledAfter = new mongoose.Types.ObjectId();
    const bFuture = new mongoose.Types.ObjectId();

    const now = new Date('2026-12-21T12:00:00Z'); // 5:30 PM IST

    const batches = [
      { _id: b1, date: '2026-12-03', startMinutes: 960, status: 'scheduled', instrumentId: { _id: instId, name: 'Guitar' }, studentIds: [{ _id: stuId, userId: { name: 'Riya' } }] },
      { _id: b2, date: '2026-12-07', startMinutes: 960, status: 'scheduled', instrumentId: { _id: instId, name: 'Guitar' }, studentIds: [{ _id: stuId, userId: { name: 'Riya' } }] },
      { _id: b3, date: '2026-12-14', startMinutes: 960, status: 'scheduled', instrumentId: { _id: instId, name: 'Guitar' }, studentIds: [{ _id: stuId, userId: { name: 'Riya' } }] },
      // Cancelled batch must NOT count in totalScheduled
      { _id: bCancelledAfter, date: '2026-12-10', startMinutes: 960, status: 'cancelled', instrumentId: { _id: instId, name: 'Guitar' }, studentIds: [{ _id: stuId, userId: { name: 'Riya' } }] },
      // Future scheduled batch counts as scheduled, NOT conducted
      { _id: bFuture, date: '2026-12-28', startMinutes: 960, status: 'scheduled', instrumentId: { _id: instId, name: 'Guitar' }, studentIds: [{ _id: stuId, userId: { name: 'Riya' } }] },
    ];

    const attendanceRecords = [
      { studentId: stuId, instrumentId: instId, batchId: { _id: b1, startMinutes: 960, status: 'scheduled' }, classDate: '2026-12-03', status: 'present' },
      // Duplicate of b1 must NOT be counted twice
      { studentId: stuId, instrumentId: instId, batchId: { _id: b1, startMinutes: 960, status: 'scheduled' }, classDate: '2026-12-03', status: 'present' },
      { studentId: stuId, instrumentId: instId, batchId: { _id: b2, startMinutes: 960, status: 'scheduled' }, classDate: '2026-12-07', status: 'absent' },
      { studentId: stuId, instrumentId: instId, batchId: { _id: b3, startMinutes: 960, status: 'scheduled' }, classDate: '2026-12-14', status: 'late' },
      // Finalized historical record from a batch cancelled later MUST still count in history/completed
      { studentId: stuId, instrumentId: instId, batchId: { _id: bCancelledAfter, startMinutes: 960, status: 'cancelled' }, classDate: '2026-12-10', status: 'present' },
      // Future record must be ignored defensively
      { studentId: stuId, instrumentId: instId, batchId: { _id: bFuture, startMinutes: 960, status: 'scheduled' }, classDate: '2026-12-28', status: 'present' },
    ];

    const result = computeClassTrackingSummary({
      batches,
      attendanceRecords,
      monthlyTarget: 8,
      now,
    });

    assert.equal(result.length, 1);
    const row = result[0];
    assert.equal(row.totalScheduled, 4); // excludes cancelled
    assert.equal(row.completed, 4); // present(2) + absent(1) + late(1), no dup, no future
    assert.equal(row.present, 2);
    assert.equal(row.absent, 1);
    assert.equal(row.late, 1);
    assert.equal(row.remaining, 4); // 8 - 4
  });

  it('records Admin correction metadata (correctedBy, correctedAt, correctionReason)', async (t) => {
    const attId = new mongoose.Types.ObjectId();
    const adminId = new mongoose.Types.ObjectId();
    const doc = {
      _id: attId,
      status: 'absent',
      notes: '',
      correctedBy: null,
      correctedAt: null,
      correctionReason: '',
      save: async function save() {
        return this;
      },
    };

    t.mock.method(Attendance, 'findById', (id) => {
      if (String(id) !== String(attId)) return null;
      const chain = {
        populate: () => chain,
        lean: async () => doc,
        then: (resolve, reject) => Promise.resolve(doc).then(resolve, reject),
      };
      return chain;
    });

    const corrected = await correctAttendance(
      String(attId),
      { status: 'present', notes: 'Verified on sign-in sheet', correctionReason: 'Marking typo' },
      adminId
    );
    assert.equal(corrected.status, 'present');
    assert.equal(corrected.correctionReason, 'Marking typo');
    assert.equal(String(doc.correctedBy), String(adminId));
    assert.ok(doc.correctedAt instanceof Date);
  });

  it('enforces student & teacher data privacy in serializers', () => {
    const raw = {
      _id: 'a1',
      batchId: { _id: 'b1', status: 'scheduled', startMinutes: 960, endMinutes: 1020 },
      classDate: '2026-12-21',
      monthKey: '2026-12',
      status: 'present',
      studentId: { _id: 's1', userId: { name: 'Secret Name', email: 'secret@example.com' } },
      teacherId: { _id: 't1', userId: { name: 'Aarav Menon' } },
      instrumentId: { _id: 'i1', name: 'Guitar' },
      roomId: { _id: 'r1', name: 'Room 1', code: 'RM-101' },
      correctedBy: { _id: 'adm', name: 'Admin Secret', role: 'admin' },
    };

    const studentView = serializeStudentAttendance(raw);
    assert.equal('student' in studentView, false);
    assert.equal('correctedBy' in studentView, false);
    assert.equal(JSON.stringify(studentView).includes('secret@example.com'), false);

    const teacherView = serializeTeacherAttendance(raw);
    assert.equal('email' in teacherView.student, false);
  });

  it('requires authentication for all Phase 4 attendance endpoints', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString();
    const endpoints = [
      ['GET', '/api/v1/attendance'],
      ['GET', '/api/v1/attendance/summary'],
      ['GET', `/api/v1/attendance/student/${fakeId}`],
      ['PATCH', `/api/v1/attendance/${fakeId}`],
      ['GET', `/api/v1/portal/teacher/attendance/batch/${fakeId}`],
      ['PUT', `/api/v1/portal/teacher/attendance/batch/${fakeId}`],
      ['GET', '/api/v1/portal/teacher/attendance/history'],
      ['GET', '/api/v1/portal/student/attendance'],
      ['GET', '/api/v1/portal/student/attendance/summary'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' || method === 'PATCH' ? JSON.stringify({}) : undefined,
      });
      const body = await res.json();
      assert.equal(res.status, 401, `Expected 401 for ${method} ${path}`);
      assert.equal(body.error.code, 'NO_TOKEN');
    }
  });
});
