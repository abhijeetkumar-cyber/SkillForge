/**
 * Input validation with zod (ADR-011 §5: the backend checks everything itself).
 *
 *   router.post('/login', validate({ body: loginBody }), controller)
 *
 * The parsed (cleaned) values REPLACE the originals, so controllers get
 * trimmed, lower-cased, typed data: req.body, req.params, and req.validQuery
 * (Express 5 does not allow replacing req.query).
 *
 * The first problem becomes 422 VALIDATION_ERROR with the field, the same
 * shape the frontend forms map to setError(field) (mock validate.js parseBody).
 */

const { ApiError } = require('../utils/ApiError');

/** The first zod issue as an ApiError. path ['people', 2, 'email'] → field 'people.2.email'. */
function toValidationError(zodError) {
  const issue = zodError.issues[0];
  const field = issue.path.length ? issue.path.join('.') : null;
  // An unknown field (strict schemas): name it, so a typo in a request is easy to find.
  // Inside a list or an object the field keeps its place: entries.0.course, not course.
  if (issue.code === 'unrecognized_keys') {
    const unknownField = [...issue.path, issue.keys[0]].join('.');
    return new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: `Unknown field: ${issue.keys.join(', ')}.`, field: unknownField });
  }
  // zod's own text for a missing or wrong-type value is technical ("Invalid input: expected
  // string, received undefined"); give a plain one. A schema's own message (the frontend's
  // words, like "Enter a whole number.") is kept as it is.
  let message = issue.message;
  if (issue.code === 'invalid_type' && message.startsWith('Invalid input')) {
    message = message.endsWith('received undefined') ? 'This field is required.' : 'Enter a valid value.';
  }
  return new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field });
}

function validate({ body, params, query } = {}) {
  return function validateRequest(req, res, next) {
    if (params) {
      const result = params.safeParse(req.params);
      if (!result.success) throw toValidationError(result.error);
      req.params = result.data;
    }
    if (query) {
      const result = query.safeParse(req.query);
      if (!result.success) throw toValidationError(result.error);
      req.validQuery = result.data;
    }
    if (body) {
      // A request with no JSON body gives undefined; check it as an empty object.
      const result = body.safeParse(req.body ?? {});
      if (!result.success) throw toValidationError(result.error);
      req.body = result.data;
    }
    next();
  };
}

module.exports = { validate, toValidationError };
