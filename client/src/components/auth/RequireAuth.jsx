// Navigate redirects when it renders. Outlet shows the matching child route.
// useLocation reads the current URL.
import { Navigate, Outlet, useLocation } from 'react-router';
// A spinning loading indicator.
import { Spinner } from '@/components/ui';
// Our hook that reads the login session from the auth context.
import { useAuth } from '@/hooks/useAuth';

/**
 * A layout route that lets only logged-in people through.
 * Anyone else goes to /login, which sends them back here after they log in.
 *
 * This only decides what the browser shows. The real protection is the API:
 * every request without a valid session gets 401.
 */
export default function RequireAuth() {
  // status is 'checking', 'authenticated' or 'anonymous'.
  // signedOutTo: set only after a "Log out" click, the page to show next.
  const { status, signedOutTo } = useAuth();
  // The page the person tried to open.
  const location = useLocation();

  // The session cookie is still being checked (GET /api/auth/me): show a spinner and wait.
  // Redirecting now could send a logged-in person to the login page by mistake.
  if (status === 'checking') {
    return (
      <div className="grid place-items-center py-24">
        {/* label: the text a screen reader announces. */}
        <Spinner size="lg" label="Checking your session" />
      </div>
    );
  }

  // Just logged out: open the chosen page, and remember no page to return to
  // (the next person who logs in here may have another role).
  if (status === 'anonymous' && signedOutTo) {
    return <Navigate to={signedOutTo} replace />;
  }

  // Not logged in (the session ended, or a link opened without a login): go to /login.
  // replace: this protected page is not kept in history, so Back does not loop.
  // state.from: the path and query string to return to after the login.
  if (status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  // Logged in: render the protected child page here.
  return <Outlet />;
}
