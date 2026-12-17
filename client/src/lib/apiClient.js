import { ApiError } from '@/services/apiError';

/**
 * The one function every service uses to call the real SkillForge API.
 *
 * Phase 9: every service calls the API through it, for example
 * `return api.post('/auth/login', { email, password })`. The services kept their
 * names, inputs and results from the first (mock) version, so the pages did not change.
 *
 * What it does for every call:
 * - Sends the request to /api/... on the app's own origin. In development the
 *   Vite proxy passes it to Express on port 4000; in production the Cloudflare
 *   Pages Function passes it to Render (ADR-011).
 * - Lets the browser send the httpOnly session cookie. JavaScript never sees
 *   or stores a token (no localStorage).
 * - Sends and reads JSON.
 * - Turns an error answer { error: { code, message, field } } into the same
 *   ApiError every service throws, so forms map `field` and pages show
 *   `message` exactly as they do today.
 */

// Every API path starts here, on the same origin as the app.
const API_BASE = '/api';

// The message when the request never reached the server (no internet, server down).
const NETWORK_MESSAGE = 'SkillForge cannot reach the server. Check your connection and try again.';

// The message when something answered, but it was not the SkillForge API (the site is not connected to it).
const NOT_API_MESSAGE = 'This site is not connected to the SkillForge server yet. Please tell your administrator.';

// The message when the server answered with an error but no readable error body.
const FALLBACK_MESSAGE = 'The server could not complete the request. Try again.';

// The paths whose 401 answer is not "the session ended": a wrong login, and the start-up check (AuthProvider reads that one itself).
const OWN_401_PATHS = new Set(['/auth/login', '/auth/me']);

// The functions to call when a request gets 401 (the session expired or was ended on the server).
const unauthorizedListeners = new Set();

/**
 * Call `listener()` when any request gets 401 UNAUTHENTICATED (not login or the start-up check).
 * AuthProvider uses it to show the app as logged out, so RequireAuth opens the login page.
 * Returns a function that removes the listener.
 */
export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

/**
 * Builds the address: '/users' + { role: 'trainer', q: '' } → '/api/users?role=trainer'.
 * Query values that are undefined, null or '' are left out.
 */
function buildUrl(path, query) {
  // Start from the API base and the given path.
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  // Add each query value that has content.
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  });
  // Only the path and query: the request stays on this origin.
  return `${url.pathname}${url.search}`;
}

/**
 * Sends one request and returns the parsed JSON answer (or null for 204 No Content).
 * Throws ApiError for every failure.
 *
 * @param {string} path   the API path after /api, for example '/auth/me'
 * @param {object} [options]
 * @param {string} [options.method]  GET, POST, PUT, PATCH or DELETE (default GET)
 * @param {object} [options.body]    sent as JSON
 * @param {object} [options.query]   added as ?key=value
 * @param {AbortSignal} [options.signal]  cancels the request (TanStack Query passes one)
 */
export async function apiRequest(path, { method = 'GET', body, query, signal } = {}) {
  // JSON in and out. Content-Type only when there is a body.
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      // Send cookies only to our own origin. The API is on the same origin, so
      // the session cookie goes with every call and never to another site.
      credentials: 'same-origin',
      signal,
    });
  } catch (error) {
    // A cancelled request is not an error to show; let the caller see the AbortError.
    if (error?.name === 'AbortError') throw error;
    // The request never reached the server.
    throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_MESSAGE });
  }

  // 204 No Content (for example a delete): nothing to read.
  if (response.status === 204) return null;

  // Read the JSON body. A body that is not JSON (a web page, or nothing) is remembered instead of a crash.
  let isJson = true;
  const data = await response.json().catch((error) => {
    // The request was cancelled while the body was on its way: the same as a cancel before it.
    if (error?.name === 'AbortError') throw error;
    isJson = false;
    return null;
  });

  // 2xx with JSON: success, return the data exactly as the API sent it.
  if (response.ok && isJson) return data;

  // 2xx without JSON: this was not the API. A host without the /api proxy answers every address with the
  // app's own index.html and status 200. Say that the server is missing, not that the person did something wrong.
  if (response.ok) throw new ApiError({ status: response.status, code: 'NOT_THE_API', message: NOT_API_MESSAGE });

  // Any other status: the API's error body, or a general message.
  const error = data?.error;
  // 401 on an ordinary request: the session is gone. Tell AuthProvider (it shows the login page).
  if (response.status === 401 && !OWN_401_PATHS.has(path)) unauthorizedListeners.forEach((listener) => listener());
  throw new ApiError({
    status: response.status,
    code: error?.code ?? 'HTTP_ERROR',
    message: error?.message ?? FALLBACK_MESSAGE,
    field: error?.field ?? null,
  });
}

/** Short forms: api.get('/auth/me'), api.post('/auth/login', { email, password }). */
export const api = {
  // Read data. `options.query` adds ?key=value.
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  // Create something or run an action.
  post: (path, body, options) => apiRequest(path, { ...options, method: 'POST', body }),
  // Replace something.
  put: (path, body, options) => apiRequest(path, { ...options, method: 'PUT', body }),
  // Change some fields.
  patch: (path, body, options) => apiRequest(path, { ...options, method: 'PATCH', body }),
  // Remove something.
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
};
