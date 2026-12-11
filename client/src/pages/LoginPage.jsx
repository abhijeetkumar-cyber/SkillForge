// Navigate is a component that sends the user to another URL when it renders.
// useLocation gives the current URL and any "state" that came with it.
import { Navigate, useLocation } from 'react-router';
// LoginForm is the email and password form (react-hook-form + zod).
import LoginForm from '@/components/auth/LoginForm';
// useAuth gives the session: status, user, signIn and signOut.
import { useAuth } from '@/hooks/useAuth';
// The home page of each role.
import { homePathOf } from '@/constants/portal';

/** /login: the login page. It shows inside AuthLayout. */
export default function LoginPage() {
  // status is 'authenticated' when someone is logged in; user is that person.
  const { status, user } = useAuth();
  // The current location. RequireAuth puts the page you wanted in location.state.from.
  const location = useLocation();

  // Someone who is already logged in has nothing to do here.
  // Send them back to the page they wanted, or to the home page of their role.
  // "?." stops an error when state is null; "??" gives the fallback value.
  // "replace" replaces /login in the browser history, so "Back" does not return here.
  if (status === 'authenticated') {
    return <Navigate to={location.state?.from ?? homePathOf(user)} replace />;
  }

  // The <>...</> fragment groups elements without adding an extra HTML element.
  return (
    <>
      {/* React 19 moves a <title> element into the page <head>: this is the browser tab text. */}
      <title>Log in | SkillForge</title>
      {/* A small gold label over the heading. */}
      <p className="grove-eyebrow">Sign in</p>
      {/* The page heading (the serif and the deep green from index.css) and a short line under it. */}
      <h1 className="mt-2 text-3xl sm:text-4xl">Welcome back</h1>
      <p className="mt-2 text-sm text-slate-600">Log in to continue your training.</p>

      {/* The login form, with space above it. */}
      <div className="mt-8">
        <LoginForm />
      </div>

      {/* There is no sign-up page: new users get an invite. &amp; shows the "&" character. */}
      {/* A thin line above it splits it from the demo accounts. */}
      <p className="mt-8 border-t border-line pt-5 text-center text-sm text-slate-600">
        No account yet? Your HR or L&amp;D admin sends you an invite by email.
      </p>
    </>
  );
}
