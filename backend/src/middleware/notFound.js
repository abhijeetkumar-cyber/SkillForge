/**
 * notFound: runs when no route matched the request.
 *
 * Express checks the routes in order. If none of them answered, the request
 * reaches this middleware, which passes a 404 ApiError to the error handler.
 * The answer is JSON, like every other API answer (Express's default would be
 * an HTML page).
 */

const { ApiError } = require('../utils/ApiError');

function notFound(req, res, next) {
  next(new ApiError({ status: 404, code: 'NOT_FOUND', message: `There is no ${req.method} ${req.path} endpoint.` }));
}

module.exports = { notFound };
