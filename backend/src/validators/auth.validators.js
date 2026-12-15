/**
 * Request schemas of /api/auth/*.
 * z.strictObject: an unknown field is refused (422), so a typo never goes unnoticed.
 */

const { z, email, newPassword } = require('./common');

// POST /auth/login (authSchemas loginSchema)
const loginBody = z.strictObject({
  email: email(),
  password: z.string({ error: 'Enter your password.' }).min(1, 'Enter your password.').max(200, 'Email or password is incorrect.'),
});

// POST /auth/password/change
const changePasswordBody = z
  .strictObject({
    currentPassword: z.string({ error: 'Enter your current password.' }).min(1, 'Enter your current password.').max(200),
    newPassword,
    confirmPassword: z.string({ error: 'Type your password again.' }).min(1, 'Type your password again.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, { error: 'Passwords do not match.', path: ['confirmPassword'] });

// POST /auth/password/forgot
const forgotPasswordBody = z.strictObject({ email: email() });

// POST /auth/password/reset
const resetPasswordBody = z
  .strictObject({
    token: z.string({ error: 'This reset link is not valid.' }).min(1, 'This reset link is not valid.').max(100),
    password: newPassword,
    confirmPassword: z.string({ error: 'Type your password again.' }).min(1, 'Type your password again.'),
  })
  .refine((values) => values.password === values.confirmPassword, { error: 'Passwords do not match.', path: ['confirmPassword'] });

module.exports = { loginBody, changePasswordBody, forgotPasswordBody, resetPasswordBody };
