// The mock "users" table, to find the user that a token belongs to.
import { users } from '@/data/users';
// Reads the session token that the app saved after login.
import { readToken } from '@/lib/sessionToken';
// The error class that every service throws.
import { ApiError } from '@/services/apiError';

/**
 * The mock "auth middleware" of the server.
 *
 * In Phase 2 the browser sends the token in each request, and an Express
 * middleware reads it, checks its signature and finds the user. Here the
 * mock services call requireRequestUser() at the start of each request
 * that needs a login, and it does the same work with the stored token.
 */

// The first part of every mock token. A token without it is not one of ours.
const TOKEN_PREFIX = 'mock-token';

/** A fake session token. The real API returns a signed JWT or sets a cookie. */
export function createMockToken(user) {
  // Build a string like "mock-token.usr_admin_01.1733480000000".
  // The parts are: the prefix, the user id and the time of login in milliseconds.
  // A real token is signed, so nobody can change the user id inside it. This one is not.
  return `${TOKEN_PREFIX}.${user.id}.${Date.now()}`;
}

/** The logged-in user of this "request", or a 401 error. */
export function requireRequestUser() {
  // Get the stored token. It is null when nobody is logged in.
  const token = readToken();
  // Split the token at each dot and keep the first two parts.
  // With no token, destructure an empty array, so both values are undefined.
  const [prefix, userId] = token ? token.split('.') : [];
  // Find the user only when the token has our prefix. Otherwise there is no user.
  const user = prefix === TOKEN_PREFIX ? users.find((candidate) => candidate.id === userId) : undefined;

  // No user, or a user that is not active (for example deactivated): the session is not valid.
  if (!user || user.status !== 'active') {
    // 401 Unauthorized. The app sends the person back to the login page.
    // In Phase 2 the Express middleware sends this same answer and stops the request.
    throw new ApiError({
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Your session has ended. Log in again.',
    });
  }
  // A valid session: give the full user row to the service that called this function.
  // In Express, the middleware puts it on req.user instead.
  return user;
}
