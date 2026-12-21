const { z } = require('zod');
const { STUDIO_DEFAULTS } = require('../config/constants');
const { isValidDateString } = require('../utils/time');
const { objectIdSchema } = require('./commonValidators');

const dateSchema = z
  .string({ required_error: 'Class date is required.' })
  .trim()
  .refine((val) => isValidDateString(val), {
    message: 'Provide a valid date in YYYY-MM-DD format.',
  });

const optionalDateQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || isValidDateString(val), {
    message: 'Invalid date filter (expected YYYY-MM-DD).',
  });

const optionalObjectIdQuerySchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || /^[a-fA-F0-9]{24}$/.test(val), {
    message: 'Invalid ID filter.',
  });

const startMinutesSchema = z.coerce
  .number({ invalid_type_error: 'Start time must be a number.' })
  .int('Start time must be a whole number of minutes.')
  .min(
    STUDIO_DEFAULTS.EVENING_START_MINUTES,
    'Classes cannot start before 3:00 PM (900 minutes).'
  )
  .max(
    STUDIO_DEFAULTS.CLOSING_MINUTES - STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
    'One-hour class cannot start after 8:00 PM (must end by 9:00 PM).'
  )
  .refine((val) => val % 30 === 0, {
    message: 'Class start time must be on the hour or half-hour (e.g. 3:00 PM, 3:30 PM).',
  });

const batchStudentsSchema = z
  .array(objectIdSchema)
  .min(1, 'Select at least 1 student for the batch.')
  .max(
    STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
    'A batch can contain a maximum of 2 students.'
  )
  .transform((ids) => [...new Set(ids)]);

const listBatchesQuerySchema = z
  .object({
    date: optionalDateQuerySchema,
    from: optionalDateQuerySchema,
    to: optionalDateQuerySchema,
    teacherId: optionalObjectIdQuerySchema,
    instrumentId: optionalObjectIdQuerySchema,
    roomId: optionalObjectIdQuerySchema,
    studentId: optionalObjectIdQuerySchema,
    status: z.enum(['all', 'scheduled', 'cancelled']).optional().default('all'),
  })
  .refine(
    (q) => {
      if (q.from && q.to) return q.to >= q.from;
      return true;
    },
    { message: 'End date must be on or after start date.', path: ['to'] }
  );

const portalBatchesQuerySchema = z
  .object({
    date: optionalDateQuerySchema,
    from: optionalDateQuerySchema,
    to: optionalDateQuerySchema,
    status: z.enum(['all', 'scheduled', 'cancelled']).optional().default('all'),
  })
  .refine(
    (q) => {
      if (q.from && q.to) return q.to >= q.from;
      return true;
    },
    { message: 'End date must be on or after start date.', path: ['to'] }
  );

const createBatchSchema = z
  .object({
    date: dateSchema,
    startMinutes: startMinutesSchema,
    endMinutes: z.coerce.number().int().optional(),
    instrumentId: objectIdSchema,
    teacherId: objectIdSchema,
    roomId: objectIdSchema,
    studentIds: batchStudentsSchema,
    notes: z.string().trim().max(400).optional().default(''),
  })
  .refine(
    (data) => {
      if (data.endMinutes !== undefined) {
        return data.endMinutes - data.startMinutes === STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES;
      }
      return true;
    },
    {
      message: 'Each class must last exactly 1 hour (60 minutes).',
      path: ['endMinutes'],
    }
  );

const updateBatchSchema = z
  .object({
    date: dateSchema.optional(),
    startMinutes: startMinutesSchema.optional(),
    endMinutes: z.coerce.number().int().optional(),
    instrumentId: objectIdSchema.optional(),
    teacherId: objectIdSchema.optional(),
    roomId: objectIdSchema.optional(),
    studentIds: batchStudentsSchema.optional(),
    notes: z.string().trim().max(400).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  })
  .refine(
    (data) => {
      if (data.startMinutes !== undefined && data.endMinutes !== undefined) {
        return data.endMinutes - data.startMinutes === STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES;
      }
      return true;
    },
    {
      message: 'Each class must last exactly 1 hour (60 minutes).',
      path: ['endMinutes'],
    }
  );

const cancelBatchSchema = z.object({
  reason: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  dateSchema,
  startMinutesSchema,
  listBatchesQuerySchema,
  portalBatchesQuerySchema,
  createBatchSchema,
  updateBatchSchema,
  cancelBatchSchema,
};

