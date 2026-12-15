// api.post sends a JSON request to the real SkillForge API (the Express backend) on the same origin.
import { api } from '@/lib/apiClient';

/*
 * Forgot and reset password (backend Phase 2; the first frontend service on the real API).
 * A reset ends every session of the account, so the person logs in again with the new password.
 *
 *   POST /api/auth/password/forgot   requestPasswordReset({ email })
 *   POST /api/auth/password/reset    resetPassword({ token, password, confirmPassword })
 *
 * Errors arrive as ApiError (apiClient builds it from the error body).
 */

/**
 * POST /api/auth/password/forgot
 * Body:  { email }
 * 202:   { message }   always the same answer, whether the email has an account or not
 * 422:   VALIDATION_ERROR (field "email")   429: RATE_LIMITED
 */
export function requestPasswordReset({ email }) {
  // Send only the email. The API emails a link that works once, for 60 minutes.
  return api.post('/auth/password/forgot', { email });
}

/**
 * POST /api/auth/password/reset
 * Body:  { token, password, confirmPassword }
 * 204:   no body (the apiClient returns null). Every session of the account ends.
 * 400:   RESET_LINK_INVALID (used, expired or unknown link)
 * 422:   VALIDATION_ERROR (field "password" or "confirmPassword")   429: RATE_LIMITED
 */
export function resetPassword({ token, password, confirmPassword }) {
  // The token comes from the link in the email (/reset-password/<token>).
  return api.post('/auth/password/reset', { token, password, confirmPassword });
}
