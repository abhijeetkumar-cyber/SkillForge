/**
 * errorHandler: the ONE place where errors become HTTP responses.
 *
 * Express knows this is an error handler because it has FOUR parameters
 * (err, req, res, next). Any `throw` in a route, or any `next(error)`, ends up
 * here. Express 5 also catches errors from `async` route functions by itself.
 *
 * Every error answer has the same shape, which the frontend's apiClient reads:
 *   { "error": { "code": "...", "message": "...", "field": "..." | null } }
 *
 * Security rule: for an unexpected error, the user gets a general message and
 * the request id. The real details (stack trace, database messages) go only
 * to the server log, never to the browser.
 */

const { ApiError } = require('../utils/ApiError');
const { logger } = require('../utils/logger');

/** Turns any error into { status, code, message, field }. */
function toApiError(err) {
  // 1. Our own errors: use them as they are.
  if (err instanceof ApiError) return err;

  // 2. express.json() could not read the body (broken JSON).
  if (err.type === 'entity.parse.failed') {
    return new ApiError({ status: 400, code: 'INVALID_JSON', message: 'The request body is not valid JSON.' });
  }

  // 3. The body is bigger than the limit set in app.js.
  if (err.type === 'entity.too.large') {
    return new ApiError({ status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' });
  }

  // 4. Mongoose could not read an id (for example /api/users/abc). To the
  //    user, a badly formed id is the same as an id that does not exist.
  if (err.name === 'CastError') {
    return new ApiError({ status: 404, code: 'NOT_FOUND', message: 'The item was not found.' });
  }

  // 5. A Mongoose schema rule failed. Report the first field that failed.
  if (err.name === 'ValidationError' && err.errors) {
    const [field, detail] = Object.entries(err.errors)[0] ?? [];
    return new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: detail?.message ?? 'Some values are not valid.', field: field ?? null });
  }

  // 6. A unique index refused a duplicate (MongoDB error 11000), for example a
  //    second user with the same email. Name the field, never its value.
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0] ?? null;
    return new ApiError({ status: 409, code: 'DUPLICATE', message: 'This value is already in use.', field });
  }

  // 7. Anything else is a bug or an outage: a general message only.
  return new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Try again later.' });
}

// `next` is unused in most cases, but Express needs all four parameters to see an error handler.
function errorHandler(err, req, res, next) {
  // If the response has already started, Express must close the connection itself.
  if (res.headersSent) return next(err);

  const apiError = toApiError(err);

  // Log server errors in full (with the stack) and expected errors briefly.
  // req.log is the request's logger from pino-http; it adds the request id.
  // Without pino-http (small test apps), the main logger is used.
  const log = req.log ?? logger;
  if (apiError.status >= 500) {
    log.error({ err }, 'Unexpected error');
  } else {
    log.warn({ code: apiError.code, status: apiError.status }, apiError.message);
  }

  const body = { error: { code: apiError.code, message: apiError.message, field: apiError.field ?? null } };

  // For a 500, give the request id so a user can quote it and we can find the log line.
  if (apiError.status >= 500 && req.id) body.error.requestId = String(req.id);

  return res.status(apiError.status).json(body);
}

module.exports = { errorHandler, toApiError };
