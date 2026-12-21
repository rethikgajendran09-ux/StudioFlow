const { z } = require('zod');
const { STUDIO_DEFAULTS } = require('../config/constants');
const { objectIdSchema, statusFilterSchema } = require('./commonValidators');

const listRoomsQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: statusFilterSchema,
});

const createRoomSchema = z
  .object({
    name: z
      .string({ required_error: 'Room name is required.' })
      .trim()
      .min(2, 'Room name must be at least 2 characters.')
      .max(60, 'Room name cannot exceed 60 characters.'),
    code: z
      .string({ required_error: 'Room code is required.' })
      .trim()
      .toUpperCase()
      .min(2, 'Room code must be at least 2 characters.')
      .max(16, 'Room code cannot exceed 16 characters.')
      .regex(/^[A-Z0-9-]+$/, 'Room code may contain only letters, numbers, and hyphens.'),
    capacity: z.coerce
      .number()
      .int('Capacity must be a whole number.')
      .min(1, 'Room capacity must be at least 1.')
      .max(
        STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
        'Maximum batch capacity is 2 students per room.'
      )
      .optional()
      .default(STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH),
    supportedInstruments: z
      .array(objectIdSchema)
      .max(20)
      .transform((ids) => [...new Set(ids)])
      .optional()
      .default([]),
    operatingStartMinutes: z.coerce
      .number()
      .int()
      .min(
        STUDIO_DEFAULTS.EVENING_START_MINUTES,
        'Room cannot open before 3:00 PM (900 minutes).'
      )
      .max(
        STUDIO_DEFAULTS.CLOSING_MINUTES - 60,
        'Opening time must allow at least one 1-hour session before 9:00 PM.'
      )
      .optional()
      .default(STUDIO_DEFAULTS.EVENING_START_MINUTES),
    operatingEndMinutes: z.coerce
      .number()
      .int()
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES, 'Room cannot operate past 9:00 PM (1260 minutes).')
      .optional()
      .default(STUDIO_DEFAULTS.CLOSING_MINUTES),
    floor: z.string().trim().max(40).optional().default(''),
    notes: z.string().trim().max(300).optional().default(''),
    isActive: z.boolean().optional().default(true),
  })
  .refine((data) => data.operatingEndMinutes > data.operatingStartMinutes, {
    message: 'Closing time must be after opening time.',
    path: ['operatingEndMinutes'],
  });

const updateRoomSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(16)
      .regex(/^[A-Z0-9-]+$/, 'Room code may contain only letters, numbers, and hyphens.')
      .optional(),
    capacity: z.coerce
      .number()
      .int('Capacity must be a whole number.')
      .min(1, 'Room capacity must be at least 1.')
      .max(
        STUDIO_DEFAULTS.MAX_STUDENTS_PER_BATCH,
        'Maximum batch capacity is 2 students per room.'
      )
      .optional(),
    supportedInstruments: z
      .array(objectIdSchema)
      .max(20)
      .transform((ids) => [...new Set(ids)])
      .optional(),
    operatingStartMinutes: z.coerce
      .number()
      .int()
      .min(STUDIO_DEFAULTS.EVENING_START_MINUTES, 'Room cannot open before 3:00 PM.')
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES - 60)
      .optional(),
    operatingEndMinutes: z.coerce
      .number()
      .int()
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES, 'Room cannot operate past 9:00 PM.')
      .optional(),
    floor: z.string().trim().max(40).optional(),
    notes: z.string().trim().max(300).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  })
  .refine(
    (data) => {
      if (data.operatingStartMinutes !== undefined && data.operatingEndMinutes !== undefined) {
        return data.operatingEndMinutes > data.operatingStartMinutes;
      }
      return true;
    },
    {
      message: 'Closing time must be after opening time.',
      path: ['operatingEndMinutes'],
    }
  );

module.exports = {
  listRoomsQuerySchema,
  createRoomSchema,
  updateRoomSchema,
};

