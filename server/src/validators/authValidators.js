const { z } = require('zod');

const loginSchema = z.object({
  email: z
    .string({ required_error: 'Email is required.' })
    .trim()
    .toLowerCase()
    .pipe(z.email('Please enter a valid email address.')),
  password: z
    .string({ required_error: 'Password is required.' })
    .min(1, 'Password is required.')
    .max(128, 'Password is too long.'),
});

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(128),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters.')
      .max(128, 'New password cannot exceed 128 characters.')
      .regex(/[A-Za-z]/, 'New password must contain at least one letter.')
      .regex(/\d/, 'New password must contain at least one number.'),
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

module.exports = {
  loginSchema,
  changePasswordSchema,
};

