// useContext reads the current value of a context.
import { useContext } from 'react';
// The context object that <AuthProvider> fills with the session.
import { AuthContext } from '@/context/authContext';

/** The login session: { status, user, signIn, signOut }. */
// A custom hook is a normal function whose name starts with "use".
// It may call other hooks, like useContext here.
export function useAuth() {
  // Read the value that the nearest <AuthProvider> above this component provides.
  const auth = useContext(AuthContext);
  // No provider above means the value is still the default null.
  // Fail loudly, so the mistake is easy to find.
  if (!auth) {
    throw new Error('useAuth() must be used inside <AuthProvider>. Check src/main.jsx.');
  }
  // Give the caller the session object: status, user, signIn and signOut.
  return auth;
}
