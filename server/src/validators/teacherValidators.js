const { z } = require('zod');
const { STUDIO_DEFAULTS } = require('../config/constants');
const {
  objectIdSchema,
  emailSchema,
  phoneSchema,
  passwordSchema,
  statusFilterSchema,
  hasOverlappingSlots,
} = require('./commonValidators');

const availabilitySlotSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0, 'Invalid day.').max(6, 'Invalid day.'),
    startMinutes: z.coerce
      .number()
      .int()
      .min(STUDIO_DEFAULTS.EVENING_START_MINUTES, 'Availability cannot start before 3:00 PM.')
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES - 30, 'Start time must leave time before 9:00 PM.'),
    endMinutes: z.coerce
      .number()
      .int()
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES, 'Availability cannot end after 9:00 PM.'),
  })
  .refine((slot) => slot.endMinutes > slot.startMinutes, {
    message: 'End time must be after start time.',
    path: ['endMinutes'],
  });

const availabilitySlotsArraySchema = z
  .array(availabilitySlotSchema)
  .max(42, 'Too many availability slots.')
  .refine((slots) => !hasOverlappingSlots(slots), {
    message: 'Availability slots on the same day cannot overlap.',
  });

const listTeachersQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: statusFilterSchema,
  instrumentId: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || /^[a-fA-F0-9]{24}$/.test(val), {
      message: 'Invalid instrument filter ID.',
    }),
});

const createTeacherSchema = z.object({
  name: z
    .string({ required_error: 'Teacher name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name cannot exceed 100 characters.'),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  instruments: z
    .array(objectIdSchema)
    .min(1, 'Assign at least one instrument to the teacher.')
    .max(20, 'Too many instruments assigned.')
    .transform((ids) => [...new Set(ids)]),
  specialization: z.string().trim().max(120).optional().default(''),
  bio: z.string().trim().max(500).optional().default(''),
  experienceYears: z.coerce.number().int().min(0).max(60).optional().default(0),
  workingDays: z
    .array(z.coerce.number().int().min(0).max(6))
    .min(1, 'Select at least one working day.')
    .max(7)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b))
    .optional()
    .default([1, 2, 3, 4, 5, 6]),
  availabilitySlots: availabilitySlotsArraySchema.optional().default([]),
  maxBatchesPerDay: z.coerce
    .number()
    .int()
    .min(1)
    .max(STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY)
    .optional()
    .default(STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY),
  maxStudentsPerDay: z.coerce
    .number()
    .int()
    .min(1)
    .max(STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY)
    .optional()
    .default(STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY),
});

const updateTeacherSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    instruments: z
      .array(objectIdSchema)
      .min(1, 'Teacher must have at least one assigned instrument.')
      .max(20)
      .transform((ids) => [...new Set(ids)])
      .optional(),
    specialization: z.string().trim().max(120).optional(),
    bio: z.string().trim().max(500).optional(),
    experienceYears: z.coerce.number().int().min(0).max(60).optional(),
    workingDays: z
      .array(z.coerce.number().int().min(0).max(6))
      .min(1, 'Select at least one working day.')
      .max(7)
      .transform((days) => [...new Set(days)].sort((a, b) => a - b))
      .optional(),
    availabilitySlots: availabilitySlotsArraySchema.optional(),
    maxBatchesPerDay: z.coerce
      .number()
      .int()
      .min(1)
      .max(STUDIO_DEFAULTS.TEACHER_BATCHES_PER_WORKING_DAY)
      .optional(),
    maxStudentsPerDay: z.coerce
      .number()
      .int()
      .min(1)
      .max(STUDIO_DEFAULTS.MAX_STUDENTS_PER_TEACHER_PER_DAY)
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

module.exports = {
  availabilitySlotSchema,
  listTeachersQuerySchema,
  createTeacherSchema,
  updateTeacherSchema,
};

