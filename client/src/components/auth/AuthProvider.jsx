// React hooks used in this file:
// useState keeps data between renders, useEffect runs code after rendering,
// useCallback and useMemo keep the same function or object between renders.
import { useCallback, useEffect, useMemo, useState } from 'react';
// useQueryClient gives access to the TanStack Query cache of fetched data.
import { useQueryClient } from '@tanstack/react-query';
// The context object that this component fills with the session.
import { AuthContext } from '@/context/authContext';
// Helpers that read, save and delete the login token in browser storage.
import { clearToken, readToken, saveToken } from '@/lib/sessionToken';
// The error class the services throw when the API answers with an error.
import { ApiError } from '@/services/apiError';
// The service function for GET /api/auth/me: "who is logged in with this token?"
import { getCurrentUser } from '@/services/authService';

/**
 * Keeps the logged-in user for the whole app.
 * On start, a stored token is checked with GET /api/auth/me. While that runs,
 * status is "checking", so protected pages wait instead of sending the
 * person to the login page by mistake.
 */
// children: everything placed between <AuthProvider> and </AuthProvider> (the whole app).
export default function AuthProvider({ children }) {
  // The cache of TanStack Query. We empty it when the user changes.
  const queryClient = useQueryClient();
  // The session state: { status, user }.
  // Passing a function to useState means it runs only once, on the first render.
  // With a stored token we must check it first ("checking"). Without one, nobody is logged in.
  const [session, setSession] = useState(() => ({
    status: readToken() ? 'checking' : 'anonymous',
    user: null,
  }));

  // useEffect runs after the first render. The empty list [] at the end means "only once".
  // Here it asks the API who belongs to the stored token.
  useEffect(() => {
    // No token: nothing to check. Returning undefined means there is no cleanup.
    if (!readToken()) return undefined;
    // The "ignore" flag. If the component goes away before the answer arrives,
    // the cleanup below sets it to true, and we skip the state update.
    let ignore = false;

    // Ask the API for the current user.
    getCurrentUser()
      // Success: the token is valid, so the person is logged in.
      .then((user) => {
        if (!ignore) setSession({ status: 'authenticated', user });
      })
      // Failure: treat the person as logged out.
      .catch((error) => {
        // The component is gone, so do nothing.
        if (ignore) return;
        // 401: the token is not valid any more, so forget it.
        if (error instanceof ApiError && error.status === 401) clearToken();
        // Show the app as logged out.
        setSession({ status: 'anonymous', user: null });
      });

    // The cleanup function. React calls it when the component is removed
    // (and between the two test runs of the effect in development Strict Mode).
    return () => {
      ignore = true;
    };
  }, []);

  // Called by the login form after a successful login.
  // useCallback keeps the same function between renders, so the context value stays stable.
  const signIn = useCallback(
    (user, token) => {
      // Keep the token, so the session survives a page reload.
      saveToken(token);
      // Remove data cached for the previous user, so nobody sees it.
      queryClient.clear();
      // Mark the person as logged in.
      setSession({ status: 'authenticated', user });
    },
    // The dependency list: make a new function only if queryClient changes.
    [queryClient],
  );

  // Called by the "Log out" button.
  const signOut = useCallback(() => {
    // Forget the token.
    clearToken();
    // Remove the cached data of this user.
    queryClient.clear();
    // Mark the person as logged out.
    setSession({ status: 'anonymous', user: null });
  }, [queryClient]);

  // A new object only when something changes, so components that read the
  // context do not render again for no reason.
  // useMemo remembers the result and builds it again only when a value in the list changes.
  const value = useMemo(() => ({ ...session, signIn, signOut }), [session, signIn, signOut]);

  // In React 19 the context object itself is the provider component.
  // Every component inside it can read "value" with useAuth().
  return <AuthContext value={value}>{children}</AuthContext>;
}
