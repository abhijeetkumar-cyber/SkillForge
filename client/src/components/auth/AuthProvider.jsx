// React hooks used in this file:
// useState keeps data between renders, useEffect runs code after rendering,
// useCallback and useMemo keep the same function or object between renders.
import { useCallback, useEffect, useMemo, useState } from 'react';
// useQueryClient gives access to the TanStack Query cache of fetched data.
import { useQueryClient } from '@tanstack/react-query';
// The context object that this component fills with the session.
import { AuthContext } from '@/context/authContext';
// onUnauthorized: tells us when any API call gets 401 (the session ended on the server).
import { onUnauthorized } from '@/lib/apiClient';
// The service functions for GET /api/auth/me ("who is logged in?") and POST /api/auth/logout.
import { getCurrentUser, logout } from '@/services/authService';

/**
 * Keeps the logged-in user for the whole app.
 *
 * The session is an httpOnly cookie (Phase 9, ADR-011): JavaScript cannot read it and stores no token.
 * On start, GET /api/auth/me asks the server whose cookie this is. While that runs,
 * status is "checking", so protected pages wait instead of sending the person to the login page by mistake.
 */
// children: everything placed between <AuthProvider> and </AuthProvider> (the whole app).
export default function AuthProvider({ children }) {
  // The cache of TanStack Query. We empty it when the user changes.
  const queryClient = useQueryClient();
  // The session state: { status, user }. Only the server knows if the cookie is valid, so start with "checking".
  const [session, setSession] = useState({ status: 'checking', user: null });

  // Runs once after the first render: ask the API who is logged in.
  useEffect(() => {
    // The "ignore" flag. If the component goes away before the answer arrives,
    // the cleanup below sets it to true, and we skip the state update.
    let ignore = false;

    // Only the first answer counts: while the server wakes up the check can take a minute, and a person who
    // logs in (or out) in that time must not be changed back by a late answer.
    const settle = (next) => setSession((current) => (current.status === 'checking' ? next : current));

    getCurrentUser()
      // 200: the cookie is valid, so the person is logged in.
      .then((user) => {
        if (!ignore) settle({ status: 'authenticated', user });
      })
      // 401 (no cookie or an ended session) or no server: show the app as logged out.
      .catch(() => {
        if (!ignore) settle({ status: 'anonymous', user: null });
      });

    // The cleanup function (React calls it on removal, and twice in development Strict Mode).
    return () => {
      ignore = true;
    };
  }, []);

  // A later API call got 401: the session expired, or an admin ended it (deactivation, password reset).
  // Show the app as logged out and drop the cached data; RequireAuth then opens the login page.
  useEffect(
    () =>
      onUnauthorized(() => {
        queryClient.clear();
        setSession((current) => (current.status === 'anonymous' ? current : { status: 'anonymous', user: null }));
      }),
    [queryClient],
  );

  // Called by the login form after a successful login (the API already set the cookie).
  // useCallback keeps the same function between renders, so the context value stays stable.
  const signIn = useCallback(
    (user) => {
      // Remove data cached for the previous user, so nobody sees it.
      queryClient.clear();
      // Mark the person as logged in.
      setSession({ status: 'authenticated', user });
    },
    [queryClient],
  );

  // Called by the "Log out" buttons. to: the page to show next ('/login' when not given).
  const signOut = useCallback(
    ({ to = '/login' } = {}) => {
      // Ask the server to end the session and clear the cookie. The page does not wait for it,
      // and a failed request changes nothing on screen (the session ends at the server's expiry anyway).
      // The next login waits for this request (authService), so it can never clear the new cookie.
      logout().catch(() => {});
      // Remove the cached data of this user.
      queryClient.clear();
      // Mark the person as logged out. signedOutTo tells RequireAuth that this was a log out, not an
      // ended session: it opens that page and does NOT remember the staff page as the page to return to,
      // so the next person who logs in on this browser starts on their own home page.
      setSession({ status: 'anonymous', user: null, signedOutTo: to });
    },
    [queryClient],
  );

  // A new object only when something changes, so components that read the
  // context do not render again for no reason.
  const value = useMemo(() => ({ ...session, signIn, signOut }), [session, signIn, signOut]);

  // In React 19 the context object itself is the provider component.
  // Every component inside it can read "value" with useAuth().
  return <AuthContext value={value}>{children}</AuthContext>;
}
