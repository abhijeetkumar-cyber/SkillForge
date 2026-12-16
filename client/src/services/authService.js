// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/**
 * Login, logout, "who is logged in" and the invite link (Phase 9: the real API).
 *
 * The session is an httpOnly cookie that the API sets on login (ADR-011).
 * JavaScript never sees or stores a token: the browser sends the cookie with every /api call.
 * A wrong email and a wrong password get the same answer, so the form cannot show which emails have accounts.
 * There is no sign-up: an account exists only after a person accepts an invite (decision D1).
 */

// The waits before a new try when the server does not answer (the free Render server sleeps and needs about a minute to wake).
const RETRY_DELAYS_MS = [1000, 3000, 8000, 15000, 25000];

/** true when the API itself did not answer: no network (0), or the proxy could not reach it (502, 503, 504). */
const isUnreachable = (error) => [0, 502, 503, 504].includes(error?.status);

/** Runs `request` and tries again while the server is unreachable. Any real answer (also a 401) ends it at once. */
async function withRetry(request) {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await request();
    } catch (error) {
      if (!isUnreachable(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return request();
}

// The last log out request (already settled: a resolved Promise until the first log out).
let pendingLogout = Promise.resolve();

/**
 * POST /api/auth/login
 * Body:    { email, password }
 * 200:     { user }  and the session cookie
 * 401:     INVALID_CREDENTIALS     403: ACCOUNT_DEACTIVATED     429: too many tries
 */
export async function login({ email, password }) {
  // Wait for a log out that is still on its way: its answer clears the session cookie,
  // and it must never arrive after the new login's cookie.
  await pendingLogout;
  return api.post('/auth/login', { email, password });
}


/**
 * POST /api/auth/logout
 * 204: the server deletes the session and clears the cookie. A second logout also gives 204.
 */
export async function logout() {
  // Keep the request, so login() can wait for it. Only the server can end the session (the page cannot delete
  // an httpOnly cookie), so a log out that did not arrive is sent again: without it, a reload on a shared
  // computer would open the account again.
  const request = withRetry(() => api.post('/auth/logout'));
  pendingLogout = request.catch(() => {});
  return request;
}

/**
 * GET /api/auth/me
 * 200: the user of the session cookie (no wrapper)     401: UNAUTHENTICATED
 * The app calls it once when it starts, to find out if the session is still valid.
 * A server that is still waking up is asked again, so a logged-in person is not shown as logged out.
 */
export async function getCurrentUser() {
  return withRetry(() => api.get('/auth/me'));
}

/**
 * GET /api/invites/:token
 * 200: { email, name, role, jobTitle, department: { id, name }, invitedBy: { id, name }, expiresAt }
 * 404: INVITE_NOT_FOUND     409: INVITE_ALREADY_USED     410: INVITE_EXPIRED
 * No login is needed: the token in the link is the proof of the invite.
 */
export async function getInvite(token) {
  return api.get(`/invites/${encodeURIComponent(token)}`);
}

/**
 * POST /api/invites/:token/accept
 * Body:    { password, confirmPassword, acceptTerms }   (the server checks all three again)
 * 201:     { user }  (the answer does not log the person in: the page opens the login form)
 * 404, 409, 410: the same errors as getInvite()     422: VALIDATION_ERROR with a field
 */
export async function acceptInvite({ token, password, confirmPassword, acceptTerms }) {
  return api.post(`/invites/${encodeURIComponent(token)}/accept`, { password, confirmPassword, acceptTerms });
}
