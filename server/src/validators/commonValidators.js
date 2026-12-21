const { z } = require('zod');

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

const objectIdSchema = z.string().trim().regex(OBJECT_ID_REGEX, 'Invalid ID format.');

const idParamSchema = z.object({
  id: objectIdSchema,
});

const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_REGEX, 'Use international phone format (e.g. +919876543210).');

const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val === '' ? undefined : val))
  .refine((val) => val === undefined || PHONE_REGEX.test(val), {
    message: 'Use international phone format (e.g. +919876543210).',
  });

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Please provide a valid email address.'));

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter.')
  .regex(/\d/, 'Password must contain at least one number.');

const statusFilterSchema = z.enum(['all', 'active', 'inactive']).optional().default('all');

const searchQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: statusFilterSchema,
});

function hasOverlappingSlots(slots) {
  const byDay = new Map();
  for (const slot of slots) {
    if (!byDay.has(slot.dayOfWeek)) byDay.set(slot.dayOfWeek, []);
    byDay.get(slot.dayOfWeek).push(slot);
  }
  for (const daySlots of byDay.values()) {
    const sorted = [...daySlots].sort((a, b) => a.startMinutes - b.startMinutes);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].startMinutes < sorted[i - 1].endMinutes) {
        return true;
      }
    }
  }
  return false;
}

module.exports = {
  OBJECT_ID_REGEX,
  PHONE_REGEX,
  objectIdSchema,
  idParamSchema,
  phoneSchema,
  optionalPhoneSchema,
  emailSchema,
  passwordSchema,
  statusFilterSchema,
  searchQuerySchema,
  hasOverlappingSlots,
};

