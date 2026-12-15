/**
 * The error every service throws when a request fails.
 * It has the same fields as the JSON error body of the API:
 *   { "error": { "code": "EMAIL_TAKEN", "message": "...", "field": "email" } }
 * plus the HTTP status.
 *
 * The Express API sends this JSON body with the status code, and apiClient
 * turns the answer back into an ApiError, so pages and forms handle every
 * error in the same way.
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
