/**
 * Shared pieces of the request schemas (zod 4).
 *
 * The messages are the frontend's (client/src/schemas/*), so the API's
 * VALIDATION_ERROR shows the same words as the form.
 */

const { z } = require('zod');
const { Types } = require('mongoose');
const { PASSWORD_MIN, PASSWORD_MAX, weakPasswordProblem } = require('../utils/password');

/** An email: trimmed, lower case, valid (authSchemas emailField). */
const email = (requiredMessage = 'Enter your email address.') =>
  z
    .string({ error: requiredMessage })
    .trim()
    .toLowerCase()
    .min(1, requiredMessage)
    .max(254, 'Use 254 characters or fewer.')
    .pipe(z.email('Enter a valid email address, like name@example.com.'));

/**
 * A new password (authSchemas newPasswordField). bcrypt reads at most 72 BYTES,
 * so the limit counts bytes ("é" is 2 bytes), the same as utils/password.js.
 */
const newPassword = z
  .string({ error: 'Enter a password.' })
  .min(PASSWORD_MIN, 'Use at least 8 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX, 'Use 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/\d/, 'Include at least one number.')
  // Not "Password123" and its relatives (the services also compare it with the account's email).
  .superRefine((value, ctx) => {
    const message = weakPasswordProblem(value);
    if (message) ctx.addIssue({ code: 'custom', message });
  });

/** A MongoDB id as a 24-character hex string. */
const objectId = (message = 'Choose a value from the list.') =>
  z.string({ error: message }).refine((value) => Types.ObjectId.isValid(value) && /^[a-f\d]{24}$/i.test(value), message);

/** An optional id: '' and undefined become null (inviteSchemas optionalId). */
const optionalObjectId = (message) => z.preprocess((value) => (value === '' || value === undefined ? null : value), objectId(message).nullable());

module.exports = { z, email, newPassword, objectId, optionalObjectId };
