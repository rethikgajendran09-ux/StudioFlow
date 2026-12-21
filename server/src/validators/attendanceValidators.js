const { z } = require('zod');
const { isValidDateString, isValidMonthKey } = require('../utils/time');
const { objectIdSchema } = require('./commonValidators');

const attendanceStatusSchema = z.enum(['present', 'absent', 'late'], {
  error: 'Attendance status must be present, absent, or late.',
});

const optionalDateQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || isValidDateString(val), {
    message: 'Invalid date filter (expected YYYY-MM-DD).',
  });

const optionalMonthQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || isValidMonthKey(val), {
    message: 'Invalid month filter (expected YYYY-MM).',
  });

const optionalObjectIdQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || /^[a-fA-F0-9]{24}$/.test(val), {
    message: 'Invalid ID filter.',
  });

const optionalStatusFilterSchema = z
  .enum(['all', 'present', 'absent', 'late'])
  .optional()
  .default('all');

const batchIdParamSchema = z.object({
  batchId: objectIdSchema,
});

const studentIdParamSchema = z.object({
  studentId: objectIdSchema,
});

const attendanceEntrySchema = z.object({
  studentId: objectIdSchema,
  status: attendanceStatusSchema,
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters.').optional().default(''),
});

const saveBatchAttendanceSchema = z.object({
  records: z
    .array(attendanceEntrySchema)
    .min(1, 'Provide at least one student attendance record.')
    .max(2, 'A batch cannot have more than 2 attendance records.')
    .refine(
      (list) => new Set(list.map((r) => r.studentId)).size === list.length,
      { message: 'Duplicate student attendance entries are not allowed in the same submission.' }
    ),
});

const correctAttendanceSchema = z.object({
  status: attendanceStatusSchema,
  notes: z.string().trim().max(300, 'Notes cannot exceed 300 characters.').optional(),
  correctionReason: z
    .string()
    .trim()
    .max(300, 'Correction reason cannot exceed 300 characters.')
    .optional()
    .default(''),
});

const adminAttendanceQuerySchema = z
  .object({
    date: optionalDateQuerySchema,
    from: optionalDateQuerySchema,
    to: optionalDateQuerySchema,
    monthKey: optionalMonthQuerySchema,
    teacherId: optionalObjectIdQuerySchema,
    studentId: optionalObjectIdQuerySchema,
    instrumentId: optionalObjectIdQuerySchema,
    batchId: optionalObjectIdQuerySchema,
    status: optionalStatusFilterSchema,
  })
  .refine(
    (q) => {
      if (q.from && q.to) return q.to >= q.from;
      return true;
    },
    { message: 'End date must be on or after start date.', path: ['to'] }
  );

const summaryQuerySchema = z.object({
  monthKey: optionalMonthQuerySchema,
  studentId: optionalObjectIdQuerySchema,
  instrumentId: optionalObjectIdQuerySchema,
  teacherId: optionalObjectIdQuerySchema,
});

const teacherHistoryQuerySchema = z
  .object({
    date: optionalDateQuerySchema,
    from: optionalDateQuerySchema,
    to: optionalDateQuerySchema,
    monthKey: optionalMonthQuerySchema,
    instrumentId: optionalObjectIdQuerySchema,
    batchId: optionalObjectIdQuerySchema,
    status: optionalStatusFilterSchema,
  })
  .refine(
    (q) => {
      if (q.from && q.to) return q.to >= q.from;
      return true;
    },
    { message: 'End date must be on or after start date.', path: ['to'] }
  );

const studentAttendanceQuerySchema = z.object({
  monthKey: optionalMonthQuerySchema,
  instrumentId: optionalObjectIdQuerySchema,
  batchId: optionalObjectIdQuerySchema,
  status: optionalStatusFilterSchema,
});

module.exports = {
  attendanceStatusSchema,
  batchIdParamSchema,
  studentIdParamSchema,
  saveBatchAttendanceSchema,
  correctAttendanceSchema,
  adminAttendanceQuerySchema,
  summaryQuerySchema,
  teacherHistoryQuerySchema,
  studentAttendanceQuerySchema,
};

