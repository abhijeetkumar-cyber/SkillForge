/**
 * The one error type that services and middleware throw on purpose.
 *
 * It has the same four fields as the frontend's ApiError
 * (client/src/services/apiError.js): status, code, message, field.
 * The error handler (middleware/errorHandler.js) turns it into this response:
 *
 *   HTTP <status>
 *   { "error": { "code": "...", "message": "...", "field": "..." | null } }
 *
 * The frontend's apiClient turns that body back into its own ApiError, so the
 * pages and forms keep working exactly as they do with the mock services.
 *
 * - status:  the HTTP status code (400, 401, 403, 404, 409, 422 ...).
 * - code:    a fixed word the frontend can check, e.g. 'INVITE_EXPIRED'.
 * - message: a sentence for the user. Never put secrets or internal details here.
 * - field:   the form field the error belongs to (e.g. 'email'), or null.
 */
class ApiError extends Error {
  constructor({ status, code, message, field = null }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

module.exports = { ApiError };
