/**
 * The role check: "may this kind of user use this route at all?"
 * Use it after authenticate():  router.get('/', auth, requireRole('admin', 'manager'), ...)
 *
 * A wrong role → 403 FORBIDDEN. This is the second of the three checks of the
 * plan (Section 5.4); the third (is THIS record yours?) is in the services.
 */

const { ApiError } = require('../utils/ApiError');

function requireRole(roles, message = 'You do not have permission to do this.') {
  const allowed = new Set(roles);
  return function checkRole(req, res, next) {
    if (!req.user || !allowed.has(req.user.role)) {
      throw new ApiError({ status: 403, code: 'FORBIDDEN', message });
    }
    next();
  };
}

module.exports = { requireRole };
