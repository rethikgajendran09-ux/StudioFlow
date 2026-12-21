const { z } = require('zod');
const {
  emailSchema,
  phoneSchema,
  optionalPhoneSchema,
  passwordSchema,
  statusFilterSchema,
} = require('./commonValidators');

const optionalDateSchema = z
  .union([z.string(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || String(val).trim() === '') return null;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? 'INVALID_DATE' : d;
  })
  .refine((val) => val !== 'INVALID_DATE', {
    message: 'Please provide a valid date of birth.',
  });

const listStudentsQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(''),
  status: statusFilterSchema,
});

const createStudentSchema = z.object({
  name: z
    .string({ required_error: 'Student name is required.' })
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(100, 'Name cannot exceed 100 characters.'),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  guardianName: z.string().trim().max(100).optional().default(''),
  guardianPhone: optionalPhoneSchema,
  smsOptIn: z.boolean().optional().default(true),
  dateOfBirth: optionalDateSchema,
  address: z.string().trim().max(250).optional().default(''),
  notes: z.string().trim().max(400).optional().default(''),
});

const updateStudentSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    guardianName: z.string().trim().max(100).optional(),
    guardianPhone: z
      .union([z.string(), z.null()])
      .optional()
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null || String(val).trim() === '') return null;
        return String(val).trim();
      })
      .refine((val) => val === undefined || val === null || /^\+?[1-9]\d{7,14}$/.test(val), {
        message: 'Use international phone format (e.g. +919876543210).',
      }),
    smsOptIn: z.boolean().optional(),
    dateOfBirth: optionalDateSchema,
    address: z.string().trim().max(250).optional(),
    notes: z.string().trim().max(400).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

module.exports = {
  listStudentsQuerySchema,
  createStudentSchema,
  updateStudentSchema,
};

