const { z } = require('zod');
const { statusFilterSchema } = require('./commonValidators');

const listInstrumentsQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: statusFilterSchema,
});

const createInstrumentSchema = z.object({
  name: z
    .string({ required_error: 'Instrument name is required.' })
    .trim()
    .min(2, 'Instrument name must be at least 2 characters.')
    .max(60, 'Instrument name cannot exceed 60 characters.'),
  description: z.string().trim().max(300, 'Description cannot exceed 300 characters.').optional().default(''),
  defaultMonthlyFee: z.coerce
    .number({ invalid_type_error: 'Monthly fee must be a number.' })
    .min(0, 'Monthly fee cannot be negative.')
    .max(1000000, 'Monthly fee seems too high.'),
  defaultDurationMinutes: z.coerce
    .number()
    .int('Duration must be a whole number of minutes.')
    .min(30, 'Duration must be at least 30 minutes.')
    .max(180, 'Duration cannot exceed 180 minutes.')
    .optional()
    .default(60),
  classesPerMonth: z.coerce
    .number()
    .int('Classes per month must be a whole number.')
    .min(1, 'Classes per month must be at least 1.')
    .max(31, 'Classes per month cannot exceed 31.')
    .optional()
    .default(8),
  isActive: z.boolean().optional().default(true),
});

const updateInstrumentSchema = z
  .object({
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).optional(),
    defaultMonthlyFee: z.coerce.number().min(0).max(1000000).optional(),
    defaultDurationMinutes: z.coerce.number().int().min(30).max(180).optional(),
    classesPerMonth: z.coerce.number().int().min(1).max(31).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

const toggleStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required.' }),
});

module.exports = {
  listInstrumentsQuerySchema,
  createInstrumentSchema,
  updateInstrumentSchema,
  toggleStatusSchema,
};

