/**
 * The error every service throws when a request fails.
 * It has the same fields as the JSON error body of the future API:
 *   { "error": { "code": "EMAIL_TAKEN", "message": "...", "field": "email" } }
 * plus the HTTP status.
 *
 * In Phase 2 the Express API sends this JSON body with the status code, and
 * a small fetch helper in React turns the answer back into an ApiError. So
 * pages and forms can handle errors in the same way in both phases.
 */
// "extends Error" makes ApiError a real JavaScript error: it has a stack
// trace, "throw" works with it, and "instanceof Error" is true.
export class ApiError extends Error {
  // The constructor takes one object, so each call names its fields.
  // "field" is optional: it defaults to null when the error is not about one form field.
  constructor({ status, code, message, field = null }) {
    // Give the message to the built-in Error class, so error.message works.
    super(message);
    // The name shows in the console and in stack traces.
    this.name = 'ApiError';
    // The HTTP status code, like 401, 404 or 422.
    this.status = status;
    // A fixed, machine-readable code, like 'INVALID_CREDENTIALS'. Code compares this, not the message.
    this.code = code;
    // The form field the error belongs to, like 'email'. Forms pass it to setError(field).
    this.field = field;
  }
}
