// zod is a library to describe the shape of data and check it.
// "z" holds all its builders: z.string(), z.object() and more.
import { z } from 'zod';

// The rules for an email input. Each step runs in order, from top to bottom.
const emailField = z
  // The value must be a string.
  .string()
  // Remove spaces at the start and the end (people often paste them).
  .trim()
  // Turn the email into lower case, so "Name@X.com" and "name@x.com" are the same account.
  .toLowerCase()
  // The field must not be empty. The text is the error message the form shows.
  .min(1, 'Enter your email address.')
  // Then hand the cleaned string to a second check: is it a real email format?
  // pipe() runs this check only after the steps above pass, so an empty field
  // shows "Enter your email address." and not the format message.
  .pipe(z.email('Enter a valid email address, like name@example.com.'));

// 72 is the most that bcrypt (the usual password hash) reads.
// The rules for a new password (accepting an invite, a reset, and an account an admin makes).
export const newPasswordField = z
  // The value must be a string.
  .string()
  // At least 8 characters long.
  .min(8, 'Use at least 8 characters.')
  // At most 72 characters long. bcrypt ignores everything after byte 72.
  .max(72, 'Use 72 characters or fewer.')
  // At least one letter, small or capital. A regex (regular expression) is a text pattern.
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  // At least one digit. "\d" means any digit from 0 to 9.
  .regex(/\d/, 'Include at least one number.');

// The login form: an email and a password.
// "export" lets the login form use it with zodResolver(loginSchema).
export const loginSchema = z.object({
  // Use the email rules from above.
  email: emailField,
  // For login, only check that the password is not empty.
  // The length rules are not shown here: they would tell an attacker what passwords look like.
  password: z.string().min(1, 'Enter your password.'),
});

// The fields of the "accept invite" form, without the "passwords match" check.
// It is kept apart so the check below can reuse two of its fields.
const acceptInviteFields = z.object({
  // The new password, with all its rules.
  password: newPasswordField,
  // The second password input only needs to be filled in. The match check comes later.
  confirmPassword: z.string().min(1, 'Type your password again.'),
  // The checkbox must be ticked: the value must be exactly true.
  // "error" sets the message zod shows when the value is anything else.
  acceptTerms: z.literal(true, { error: 'Accept the policy to activate your account.' }),
});

// The full "accept invite" schema: the fields above plus one check across two fields.
// refine() adds a custom rule. The function returns true when the data is fine.
export const acceptInviteSchema = acceptInviteFields.refine(
  // The rule: the two password inputs must hold the same text.
  (values) => values.password === values.confirmPassword,
  {
    // The message when the rule fails.
    error: 'Passwords do not match.',
    // Show the message under the "confirm password" input, not on the whole form.
    path: ['confirmPassword'],
    // By default zod skips this check while ANY other field is invalid.
    // Run it as soon as the two password fields are valid on their own.
    // pick() makes a smaller schema with only those two fields, and safeParse
    // checks them without throwing. payload.value is the form data.
    when: (payload) =>
      acceptInviteFields.pick({ password: true, confirmPassword: true }).safeParse(payload.value).success,
  },
);

// The "forgot password" form: only the email of the account.
// The same email rules as the login form (trimmed, lower case, a valid address).
export const forgotPasswordSchema = z.object({
  // The address the reset link goes to.
  email: emailField,
});

// The fields of the "choose a new password" form, without the "passwords match" check.
const resetPasswordFields = z.object({
  // The new password, with the same rules as the accept invite form.
  password: newPasswordField,
  // The second password input only needs to be filled in. The match check comes next.
  confirmPassword: z.string().min(1, 'Type your password again.'),
});

// The full "choose a new password" schema: the two fields plus the match check.
export const resetPasswordSchema = resetPasswordFields.refine(
  // The rule: both inputs hold the same text.
  (values) => values.password === values.confirmPassword,
  {
    // The message when the rule fails.
    error: 'Passwords do not match.',
    // Show it under the "confirm password" input.
    path: ['confirmPassword'],
    // Run the check as soon as both fields are valid on their own (see acceptInviteSchema).
    when: (payload) => resetPasswordFields.safeParse(payload.value).success,
  },
);
