// zod makes the rules of the form.
import { z } from 'zod';

/*
 * The admin's Settings form. The page validates with this schema, and the API checks the same rules again.
 * z.coerce.number() turns the text of a number field into a number.
 */
export const settingsSchema = z.object({
  // How long an invite link works.
  inviteValidDays: z.coerce.number({ error: 'Enter a number.' }).int('Enter a whole number.').min(1, 'Use 1 day or more.').max(30, 'Use 30 days or fewer.'),
  // How many days without activity make a trainee "falling behind".
  fallingBehindIdleDays: z.coerce.number({ error: 'Enter a number.' }).int('Enter a whole number.').min(3, 'Use 3 days or more.').max(60, 'Use 60 days or fewer.'),
});
