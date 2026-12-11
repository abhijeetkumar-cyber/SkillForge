// The error every service throws.
import { ApiError } from '@/services/apiError';

/**
 * Check a request body with a zod schema, as the Express route will (Phase 2: a validation middleware).
 * Returns the cleaned values, or throws 422 VALIDATION_ERROR with the first problem and its field.
 * The field is the path joined with dots, like "questions.0.text", so a form can show it at the right input.
 */
export function parseBody(schema, input) {
  // safeParse() never throws: it returns { success, data } or { success: false, error }.
  const parsed = schema.safeParse(input ?? {});
  if (parsed.success) return parsed.data;
  // The first problem is enough: the form shows it, the user fixes it, and sends again.
  const issue = parsed.error.issues[0];
  throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: issue.message, field: issue.path.join('.') });
}
