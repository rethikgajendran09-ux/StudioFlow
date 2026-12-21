const { z } = require('zod');
const { STUDIO_DEFAULTS } = require('../config/constants');
const { hasOverlappingSlots } = require('./commonValidators');

const studentAvailabilitySlotSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0, 'Invalid day.').max(6, 'Invalid day.'),
    startMinutes: z.coerce
      .number()
      .int()
      .min(STUDIO_DEFAULTS.EVENING_START_MINUTES, 'Availability cannot start before 3:00 PM.')
      .max(
        STUDIO_DEFAULTS.CLOSING_MINUTES - STUDIO_DEFAULTS.DEFAULT_SESSION_DURATION_MINUTES,
        'Start time must allow a 1-hour class before 9:00 PM.'
      ),
    endMinutes: z.coerce
      .number()
      .int()
      .max(STUDIO_DEFAULTS.CLOSING_MINUTES, 'Availability cannot end after 9:00 PM.'),
  })
  .refine((slot) => slot.endMinutes > slot.startMinutes, {
    message: 'End time must be after start time.',
    path: ['endMinutes'],
  });

const upsertStudentAvailabilitySchema = z.object({
  preferredDays: z
    .array(z.coerce.number().int().min(0).max(6))
    .min(1, 'Select at least one preferred day.')
    .max(7)
    .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  availabilitySlots: z
    .array(studentAvailabilitySlotSchema)
    .max(42, 'Too many availability slots.')
    .refine((slots) => !hasOverlappingSlots(slots), {
      message: 'Availability slots on the same day cannot overlap.',
    })
    .optional()
    .default([]),
  notes: z.string().trim().max(300).optional().default(''),
});

module.exports = {
  studentAvailabilitySlotSchema,
  upsertStudentAvailabilitySchema,
};

