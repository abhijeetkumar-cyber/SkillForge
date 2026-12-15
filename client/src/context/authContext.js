// createContext makes a "context": a way to share a value with many components
// without passing it down as props through every level.
import { createContext } from 'react';

/**
 * The login session, shared with every component under <AuthProvider>.
 * Value: { status, user, signIn, signOut }
 *   status: 'checking' (GET /api/auth/me is asking the server about the session cookie), 'authenticated' or 'anonymous'
 * Read it with the useAuth() hook, not with this object directly.
 */
// Create the context object. The default value is null.
// A component only gets null when it is NOT inside <AuthProvider>.
// useAuth() checks for that null and throws a clear error.
export const AuthContext = createContext(null);
