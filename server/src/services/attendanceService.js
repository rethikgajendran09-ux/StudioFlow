const Attendance = require('../models/Attendance');
const Batch = require('../models/Batch');
const StudentProfile = require('../models/StudentProfile');
const StudioSettings = require('../models/StudioSettings');
const AppError = require('../utils/AppError');
const { STUDIO_DEFAULTS } = require('../config/constants');
const {
  getCurrentMonthKeyIst,
  getMonthDateBounds,
  isFutureClass,
} = require('../utils/time');

async function getMonthlyClassTarget() {
  const settings = await StudioSettings.findOne(
    { singletonKey: 'studio_settings' },
    'regularClassesPerMonth'
  ).lean();
  return settings?.regularClassesPerMonth ?? STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH;
}

/**
 * Pure helper validating whether attendance can be marked/updated for a batch.
 * Exported for deterministic unit testing.
 */
function checkBatchAttendanceEligibility(batch, teacherUserId, now = new Date()) {
  if (!batch) {
    throw AppError.notFound('Batch not found.', 'BATCH_NOT_FOUND');
  }
  if (String(batch.teacherUserId) !== String(teacherUserId)) {
    throw AppError.forbidden(
      'You are not authorized to access or mark attendance for another teacher’s batch.',
      'FORBIDDEN_BATCH'
    );
  }
  if (batch.status === 'cancelled') {
    return {
      canMark: false,
      code: 'BATCH_CANCELLED',
      reason: 'Attendance cannot be marked for a cancelled batch.',
    };
  }
  if (isFutureClass(batch.date, batch.startMinutes, now)) {
    return {
      canMark: false,
      code: 'FUTURE_CLASS',
      reason: 'Attendance cannot be marked before the class starts (Asia/Kolkata).',
    };
  }
  return {
    canMark: true,
    code: null,
    reason: null,
  };
}

/**
 * Pure class-tracking & monthly summary calculator.
 * - Counts totalScheduled strictly from non-cancelled batches in the month.
 * - Counts completed/present/absent/late from unique finalized attendance records
 *   (keyed by studentId + batchId + classDate), ignoring future classes.
 * - Preserves historical finalized attendance even if the batch was later cancelled.
 * - Remaining = max(0, monthlyTarget - completed).
 */
function computeClassTrackingSummary({
  batches = [],
  attendanceRecords = [],
  monthlyTarget = STUDIO_DEFAULTS.REGULAR_CLASSES_PER_MONTH,
  studentFilterId = null,
  instrumentFilterId = null,
  batchStartById = new Map(),
  studentMetaById = new Map(),
  instrumentMetaById = new Map(),
  now = new Date(),
}) {
  const groups = new Map();

  function ensureGroup(studentId, instrumentId) {
    const sKey = String(studentId);
    const iKey = String(instrumentId);
    const key = `${sKey}::${iKey}`;
    if (!groups.has(key)) {
      const stuMeta = studentMetaById.get(sKey) || { _id: sKey, name: 'Unknown Student', email: '' };
      const instMeta = instrumentMetaById.get(iKey) || { _id: iKey, name: 'Unknown Instrument' };
      groups.set(key, {
        student: stuMeta,
        instrument: instMeta,
        monthlyTarget,
        totalScheduled: 0,
        completed: 0,
        present: 0,
        absent: 0,
        late: 0,
        remaining: monthlyTarget,
        batches: new Map(),
      });
    }
    return groups.get(key);
  }

  function ensureBatchBucket(group, batchId, classDate, status = 'scheduled') {
    const bKey = String(batchId);
    if (!group.batches.has(bKey)) {
      group.batches.set(bKey, {
        batchId: bKey,
        classDate: classDate || null,
        batchStatus: status,
        attendanceStatus: null,
      });
    }
    return group.batches.get(bKey);
  }

  // 1. Count scheduled (non-cancelled) batches
  for (const batch of batches) {
    if (batch.status === 'cancelled') continue;
    const instId = batch.instrumentId?._id || batch.instrumentId;
    if (instrumentFilterId && String(instId) !== String(instrumentFilterId)) continue;

    if (!instrumentMetaById.has(String(instId)) && batch.instrumentId?.name) {
      instrumentMetaById.set(String(instId), {
        _id: String(instId),
        name: batch.instrumentId.name,
      });
    }

    const studentList = Array.isArray(batch.studentIds) ? batch.studentIds : [];
    for (const stuRef of studentList) {
      const stuId = stuRef?._id || stuRef;
      if (studentFilterId && String(stuId) !== String(studentFilterId)) continue;

      if (!studentMetaById.has(String(stuId)) && stuRef?.userId?.name) {
        studentMetaById.set(String(stuId), {
          _id: String(stuId),
          name: stuRef.userId.name,
          email: stuRef.userId.email || '',
        });
      }

      const group = ensureGroup(stuId, instId);
      group.totalScheduled += 1;
      ensureBatchBucket(group, batch._id, batch.date, batch.status);
    }
  }

  // 2. Deduplicate finalized attendance records & ignore future classes
  const seenKeys = new Set();
  for (const record of attendanceRecords) {
    const stuId = record.studentId?._id || record.studentId;
    const instId = record.instrumentId?._id || record.instrumentId;
    const bId = record.batchId?._id || record.batchId;

    if (studentFilterId && String(stuId) !== String(studentFilterId)) continue;
    if (instrumentFilterId && String(instId) !== String(instrumentFilterId)) continue;

    const dedupeKey = `${String(stuId)}::${String(bId)}::${record.classDate}`;
    if (seenKeys.has(dedupeKey)) continue;

    // Exclude any future class defensively
    const batchStart =
      batchStartById.get(String(bId)) ??
      record.batchId?.startMinutes ??
      900; // default 3:00 PM if batch missing
    if (isFutureClass(record.classDate, batchStart, now)) continue;

    seenKeys.add(dedupeKey);

    if (!instrumentMetaById.has(String(instId)) && record.instrumentId?.name) {
      instrumentMetaById.set(String(instId), {
        _id: String(instId),
        name: record.instrumentId.name,
      });
    }
    if (!studentMetaById.has(String(stuId)) && record.studentId?.userId?.name) {
      studentMetaById.set(String(stuId), {
        _id: String(stuId),
        name: record.studentId.userId.name,
        email: record.studentId.userId.email || '',
      });
    }

    const group = ensureGroup(stuId, instId);
    group.completed += 1;
    if (record.status === 'present') group.present += 1;
    else if (record.status === 'absent') group.absent += 1;
    else if (record.status === 'late') group.late += 1;

    const bucket = ensureBatchBucket(
      group,
      bId,
      record.classDate,
      record.batchId?.status || 'scheduled'
    );
    bucket.attendanceStatus = record.status;
  }

  // 3. Finalize remaining counts and sort cleanly
  return Array.from(groups.values())
    .map((group) => ({
      student: group.student,
      instrument: group.instrument,
      monthlyTarget: group.monthlyTarget,
      totalScheduled: group.totalScheduled,
      completed: group.completed,
      present: group.present,
      absent: group.absent,
      late: group.late,
      remaining: Math.max(0, group.monthlyTarget - group.completed),
      batches: Array.from(group.batches.values()).sort((a, b) =>
        String(a.classDate || '').localeCompare(String(b.classDate || ''))
      ),
    }))
    .sort((a, b) => {
      const nameCmp = String(a.student.name || '').localeCompare(String(b.student.name || ''));
      if (nameCmp !== 0) return nameCmp;
      return String(a.instrument.name || '').localeCompare(String(b.instrument.name || ''));
    });
}

function serializeAdminAttendance(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const student = obj.studentId && typeof obj.studentId === 'object' ? obj.studentId : null;
  const studentUser =
    student?.userId && typeof student.userId === 'object' ? student.userId : null;
  const teacher = obj.teacherId && typeof obj.teacherId === 'object' ? obj.teacherId : null;
  const teacherUser =
    teacher?.userId && typeof teacher.userId === 'object' ? teacher.userId : null;
  const batch = obj.batchId && typeof obj.batchId === 'object' ? obj.batchId : null;

  return {
    _id: obj._id,
    batchId: batch ? batch._id : obj.batchId,
    batchStatus: batch?.status || null,
    startMinutes: batch?.startMinutes ?? null,
    endMinutes: batch?.endMinutes ?? null,
    classDate: obj.classDate,
    monthKey: obj.monthKey,
    status: obj.status,
    notes: obj.notes || '',
    student: student
      ? {
          _id: student._id,
          name: studentUser?.name || '',
          email: studentUser?.email || '',
        }
      : { _id: obj.studentId, name: '' },
    teacher: teacher
      ? {
          _id: teacher._id,
          name: teacherUser?.name || '',
        }
      : { _id: obj.teacherId, name: '' },
    instrument:
      obj.instrumentId && typeof obj.instrumentId === 'object'
        ? { _id: obj.instrumentId._id, name: obj.instrumentId.name, slug: obj.instrumentId.slug }
        : { _id: obj.instrumentId, name: '' },
    room:
      obj.roomId && typeof obj.roomId === 'object'
        ? { _id: obj.roomId._id, name: obj.roomId.name, code: obj.roomId.code }
        : null,
    markedBy:
      obj.markedBy && typeof obj.markedBy === 'object'
        ? { _id: obj.markedBy._id, name: obj.markedBy.name, role: obj.markedBy.role }
        : null,
    markedAt: obj.markedAt,
    correctedBy:
      obj.correctedBy && typeof obj.correctedBy === 'object'
        ? { _id: obj.correctedBy._id, name: obj.correctedBy.name, role: obj.correctedBy.role }
        : null,
    correctedAt: obj.correctedAt || null,
    correctionReason: obj.correctionReason || '',
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };
}

function serializeTeacherAttendance(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const student = obj.studentId && typeof obj.studentId === 'object' ? obj.studentId : null;
  const studentUser =
    student?.userId && typeof student.userId === 'object' ? student.userId : null;
  const batch = obj.batchId && typeof obj.batchId === 'object' ? obj.batchId : null;

  return {
    _id: obj._id,
    batchId: batch ? batch._id : obj.batchId,
    batchStatus: batch?.status || null,
    startMinutes: batch?.startMinutes ?? null,
    endMinutes: batch?.endMinutes ?? null,
    classDate: obj.classDate,
    monthKey: obj.monthKey,
    status: obj.status,
    notes: obj.notes || '',
    student: student
      ? { _id: student._id, name: studentUser?.name || 'Student' }
      : { _id: obj.studentId, name: 'Student' },
    instrument:
      obj.instrumentId && typeof obj.instrumentId === 'object'
        ? { _id: obj.instrumentId._id, name: obj.instrumentId.name }
        : null,
    room:
      obj.roomId && typeof obj.roomId === 'object'
        ? { _id: obj.roomId._id, name: obj.roomId.name, code: obj.roomId.code }
        : null,
    markedAt: obj.markedAt,
    correctedAt: obj.correctedAt || null,
    updatedAt: obj.updatedAt,
  };
}

function serializeStudentAttendance(doc) {
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  const teacher = obj.teacherId && typeof obj.teacherId === 'object' ? obj.teacherId : null;
  const teacherUser =
    teacher?.userId && typeof teacher.userId === 'object' ? teacher.userId : null;
  const batch = obj.batchId && typeof obj.batchId === 'object' ? obj.batchId : null;

  // Strict privacy: never expose any other student's identity or private info
  return {
    _id: obj._id,
    batchId: batch ? batch._id : obj.batchId,
    batchStatus: batch?.status || null,
    startMinutes: batch?.startMinutes ?? null,
    endMinutes: batch?.endMinutes ?? null,
    classDate: obj.classDate,
    monthKey: obj.monthKey,
    status: obj.status,
    notes: obj.notes || '',
    instrument:
      obj.instrumentId && typeof obj.instrumentId === 'object'
        ? { _id: obj.instrumentId._id, name: obj.instrumentId.name }
        : null,
    teacher: teacher
      ? { _id: teacher._id, name: teacherUser?.name || 'Teacher' }
      : null,
    room:
      obj.roomId && typeof obj.roomId === 'object'
        ? { _id: obj.roomId._id, name: obj.roomId.name, code: obj.roomId.code }
        : null,
    markedAt: obj.markedAt,
    correctedAt: obj.correctedAt || null,
  };
}

function buildAttendanceDateFilter(query = {}) {
  const filter = {};
  if (query.date) {
    filter.classDate = query.date;
  } else if (query.monthKey) {
    filter.monthKey = query.monthKey;
  } else if (query.from || query.to) {
    filter.classDate = {};
    if (query.from) filter.classDate.$gte = query.from;
    if (query.to) filter.classDate.$lte = query.to;
  }
  if (query.status && query.status !== 'all') {
    filter.status = query.status;
  }
  return filter;
}

function populateAttendanceQuery(query, includePrivateStudent = true) {
  return query
    .populate('batchId', 'date startMinutes endMinutes status')
    .populate('instrumentId', 'name slug')
    .populate('roomId', 'name code')
    .populate({
      path: 'teacherId',
      select: 'userId',
      populate: { path: 'userId', select: 'name' },
    })
    .populate({
      path: 'studentId',
      select: 'userId',
      populate: {
        path: 'userId',
        select: includePrivateStudent ? 'name email' : 'name',
      },
    })
    .populate('markedBy', 'name role')
    .populate('correctedBy', 'name role');
}

// ---------- Teacher Operations ----------

async function getTeacherBatchAttendance(batchId, teacherUserId, now = new Date()) {
  const batch = await Batch.findById(batchId)
    .populate('instrumentId', 'name slug')
    .populate('roomId', 'name code')
    .populate({
      path: 'studentIds',
      select: 'userId',
      populate: { path: 'userId', select: 'name' },
    })
    .lean();

  const eligibility = checkBatchAttendanceEligibility(batch, teacherUserId, now);

  const savedRecords = await Attendance.find({
    batchId: batch._id,
    classDate: batch.date,
  }).lean();

  const recordByStudentId = new Map(savedRecords.map((r) => [String(r.studentId), r]));

  const roster = (batch.studentIds || []).map((stu) => {
    const saved = recordByStudentId.get(String(stu._id));
    return {
      studentId: String(stu._id),
      name: stu.userId?.name || 'Student',
      attendanceId: saved ? String(saved._id) : null,
      status: saved ? saved.status : null,
      notes: saved ? saved.notes || '' : '',
      markedAt: saved ? saved.markedAt : null,
      correctedAt: saved ? saved.correctedAt : null,
    };
  });

  return {
    batch: {
      _id: batch._id,
      date: batch.date,
      startMinutes: batch.startMinutes,
      endMinutes: batch.endMinutes,
      status: batch.status,
      instrument: batch.instrumentId
        ? { _id: batch.instrumentId._id, name: batch.instrumentId.name }
        : null,
      room: batch.roomId
        ? { _id: batch.roomId._id, name: batch.roomId.name, code: batch.roomId.code }
        : null,
      cancellationReason: batch.cancellationReason || '',
    },
    canMark: eligibility.canMark,
    lockCode: eligibility.code,
    lockReason: eligibility.reason,
    roster,
  };
}

async function saveTeacherBatchAttendance(batchId, records, teacherUserId, now = new Date()) {
  const batch = await Batch.findById(batchId).lean();
  const eligibility = checkBatchAttendanceEligibility(batch, teacherUserId, now);

  if (!eligibility.canMark) {
    throw AppError.badRequest(eligibility.reason, undefined, eligibility.code);
  }

  const enrolledIds = new Set((batch.studentIds || []).map(String));
  const studentIndex = new Map(
    (batch.studentIds || []).map((stuId, idx) => [String(stuId), String(batch.studentUserIds[idx])])
  );

  for (const entry of records) {
    if (!enrolledIds.has(String(entry.studentId))) {
      throw AppError.badRequest(
        'One or more students are not assigned to this batch.',
        undefined,
        'STUDENT_NOT_IN_BATCH'
      );
    }
  }

  const monthKey = batch.date.slice(0, 7);

  // Upsert sequentially using the unique (studentId, batchId, classDate) compound index
  for (const entry of records) {
    await Attendance.findOneAndUpdate(
      {
        studentId: entry.studentId,
        batchId: batch._id,
        classDate: batch.date,
      },
      {
        $set: {
          status: entry.status,
          notes: entry.notes || '',
          markedBy: teacherUserId,
          markedAt: new Date(),
        },
        $setOnInsert: {
          studentUserId: studentIndex.get(String(entry.studentId)),
          teacherId: batch.teacherId,
          teacherUserId: batch.teacherUserId,
          instrumentId: batch.instrumentId,
          roomId: batch.roomId,
          monthKey,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
  }

  return getTeacherBatchAttendance(batchId, teacherUserId, now);
}

async function listTeacherAttendanceHistory(teacherUserId, query = {}) {
  const filter = {
    ...buildAttendanceDateFilter(query),
    teacherUserId,
  };
  if (query.instrumentId) filter.instrumentId = query.instrumentId;
  if (query.batchId) filter.batchId = query.batchId;

  const docs = await populateAttendanceQuery(
    Attendance.find(filter).sort({ classDate: -1, updatedAt: -1 }),
    false
  ).lean();

  return docs.map(serializeTeacherAttendance);
}

// ---------- Admin Operations ----------

async function listAdminAttendance(query = {}) {
  const filter = buildAttendanceDateFilter(query);
  if (query.teacherId) filter.teacherId = query.teacherId;
  if (query.studentId) filter.studentId = query.studentId;
  if (query.instrumentId) filter.instrumentId = query.instrumentId;
  if (query.batchId) filter.batchId = query.batchId;

  const docs = await populateAttendanceQuery(
    Attendance.find(filter).sort({ classDate: -1, updatedAt: -1 }),
    true
  ).lean();

  return docs.map(serializeAdminAttendance);
}

async function correctAttendance(attendanceId, payload, adminUserId) {
  const record = await Attendance.findById(attendanceId);
  if (!record) {
    throw AppError.notFound('Attendance record not found.', 'ATTENDANCE_NOT_FOUND');
  }

  record.status = payload.status;
  if (payload.notes !== undefined) record.notes = payload.notes;
  record.correctedBy = adminUserId;
  record.correctedAt = new Date();
  record.correctionReason = payload.correctionReason || '';

  await record.save();

  const populated = await populateAttendanceQuery(Attendance.findById(record._id), true).lean();
  return serializeAdminAttendance(populated);
}

async function getMonthlyAttendanceSummary({
  monthKey,
  studentId,
  instrumentId,
  teacherId,
  now = new Date(),
} = {}) {
  const targetMonth = monthKey || getCurrentMonthKeyIst(now);
  const { from, to } = getMonthDateBounds(targetMonth);
  const monthlyTarget = await getMonthlyClassTarget();

  const batchFilter = {
    date: { $gte: from, $lte: to },
    status: 'scheduled',
  };
  if (studentId) batchFilter.studentIds = studentId;
  if (instrumentId) batchFilter.instrumentId = instrumentId;
  if (teacherId) batchFilter.teacherId = teacherId;

  const attendanceFilter = {
    monthKey: targetMonth,
  };
  if (studentId) attendanceFilter.studentId = studentId;
  if (instrumentId) attendanceFilter.instrumentId = instrumentId;
  if (teacherId) attendanceFilter.teacherId = teacherId;

  const [batches, attendanceRecords] = await Promise.all([
    Batch.find(batchFilter)
      .populate('instrumentId', 'name')
      .populate({
        path: 'studentIds',
        select: 'userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .lean(),
    Attendance.find(attendanceFilter)
      .populate('batchId', 'startMinutes status')
      .populate('instrumentId', 'name')
      .populate({
        path: 'studentId',
        select: 'userId',
        populate: { path: 'userId', select: 'name email' },
      })
      .lean(),
  ]);

  const batchStartById = new Map(batches.map((b) => [String(b._id), b.startMinutes]));
  for (const rec of attendanceRecords) {
    if (rec.batchId?._id && rec.batchId?.startMinutes !== undefined) {
      batchStartById.set(String(rec.batchId._id), rec.batchId.startMinutes);
    }
  }

  const summaries = computeClassTrackingSummary({
    batches,
    attendanceRecords,
    monthlyTarget,
    studentFilterId: studentId,
    instrumentFilterId: instrumentId,
    batchStartById,
    now,
  });

  return {
    monthKey: targetMonth,
    monthlyTarget,
    summaries,
  };
}

async function getAdminStudentAttendanceDetail(studentId, query = {}) {
  const student = await StudentProfile.findById(studentId)
    .populate('userId', 'name email phone isActive')
    .lean();
  if (!student) {
    throw AppError.notFound('Student not found.', 'STUDENT_NOT_FOUND');
  }

  const monthKey = query.monthKey || getCurrentMonthKeyIst();
  const [records, summaryResult] = await Promise.all([
    listAdminAttendance({
      studentId,
      monthKey: query.monthKey,
      instrumentId: query.instrumentId,
      status: query.status,
    }),
    getMonthlyAttendanceSummary({
      monthKey,
      studentId,
      instrumentId: query.instrumentId,
    }),
  ]);

  return {
    student: {
      _id: student._id,
      name: student.userId?.name || '',
      email: student.userId?.email || '',
      phone: student.userId?.phone || '',
      isActive: student.isActive,
    },
    records,
    monthlySummary: summaryResult,
  };
}

// ---------- Student Operations (strict privacy) ----------

async function listStudentAttendance(studentUserId, query = {}) {
  const filter = {
    ...buildAttendanceDateFilter(query),
    studentUserId,
  };
  if (query.instrumentId) filter.instrumentId = query.instrumentId;
  if (query.batchId) filter.batchId = query.batchId;

  const docs = await Attendance.find(filter)
    .populate('batchId', 'date startMinutes endMinutes status')
    .populate('instrumentId', 'name slug')
    .populate('roomId', 'name code')
    .populate({
      path: 'teacherId',
      select: 'userId',
      populate: { path: 'userId', select: 'name' },
    })
    .sort({ classDate: -1, markedAt: -1 })
    .lean();

  return docs.map(serializeStudentAttendance);
}

async function getStudentMonthlySummary(studentUserId, query = {}, now = new Date()) {
  const profile = await StudentProfile.findOne({ userId: studentUserId })
    .populate('userId', 'name')
    .lean();
  if (!profile) {
    throw AppError.notFound('Student profile not found.', 'STUDENT_NOT_FOUND');
  }

  const targetMonth = query.monthKey || getCurrentMonthKeyIst(now);
  const { from, to } = getMonthDateBounds(targetMonth);
  const monthlyTarget = await getMonthlyClassTarget();

  const batchFilter = {
    date: { $gte: from, $lte: to },
    status: 'scheduled',
    studentIds: profile._id,
  };
  if (query.instrumentId) batchFilter.instrumentId = query.instrumentId;

  const attendanceFilter = {
    monthKey: targetMonth,
    studentId: profile._id,
  };
  if (query.instrumentId) attendanceFilter.instrumentId = query.instrumentId;

  const [batches, attendanceRecords] = await Promise.all([
    Batch.find(batchFilter).populate('instrumentId', 'name').lean(),
    Attendance.find(attendanceFilter)
      .populate('batchId', 'startMinutes status')
      .populate('instrumentId', 'name')
      .lean(),
  ]);

  const batchStartById = new Map(batches.map((b) => [String(b._id), b.startMinutes]));
  for (const rec of attendanceRecords) {
    if (rec.batchId?._id && rec.batchId?.startMinutes !== undefined) {
      batchStartById.set(String(rec.batchId._id), rec.batchId.startMinutes);
    }
  }

  const studentMetaById = new Map([
    [String(profile._id), { _id: String(profile._id), name: profile.userId?.name || 'Student' }],
  ]);

  const summaries = computeClassTrackingSummary({
    batches,
    attendanceRecords,
    monthlyTarget,
    studentFilterId: profile._id,
    instrumentFilterId: query.instrumentId,
    batchStartById,
    studentMetaById,
    now,
  });

  // Never include any email/co-student data in student response
  return {
    monthKey: targetMonth,
    monthlyTarget,
    instruments: summaries.map((s) => ({
      instrument: s.instrument,
      monthlyTarget: s.monthlyTarget,
      totalScheduled: s.totalScheduled,
      completed: s.completed,
      present: s.present,
      absent: s.absent,
      late: s.late,
      remaining: s.remaining,
      batches: s.batches,
    })),
  };
}

module.exports = {
  checkBatchAttendanceEligibility,
  computeClassTrackingSummary,
  serializeTeacherAttendance,
  serializeStudentAttendance,
  getTeacherBatchAttendance,
  saveTeacherBatchAttendance,
  listTeacherAttendanceHistory,
  listAdminAttendance,
  correctAttendance,
  getMonthlyAttendanceSummary,
  getAdminStudentAttendanceDetail,
  listStudentAttendance,
  getStudentMonthlySummary,
};

