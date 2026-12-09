// useEffect runs code after the component renders (here: load the invite).
// useState keeps a value that, when changed, makes React render the component again.
import { useEffect, useState } from 'react';
// Link changes the URL without a reload. useParams reads URL parameters such as :token.
import { Link, useParams } from 'react-router';
// The form where the new user sets the first password.
import AcceptInviteForm from '@/components/auth/AcceptInviteForm';
// A small card that shows the invite data (email, role, job title, department, who invited).
import InviteDetails from '@/components/auth/InviteDetails';
// UI kit parts: an alert box, a loading spinner, and a function that makes button classes.
import { Alert, Spinner, buttonClasses } from '@/components/ui';
// ApiError is the error class that our services throw, with a code and a message.
import { ApiError } from '@/services/apiError';
// getInvite loads one invite by its token (mock of GET /api/invites/:token).
import { getInvite } from '@/services/authService';

// A clear title for each known error code. Other codes get a general title.
const ERROR_TITLES = {
  INVITE_EXPIRED: 'This invite has expired',
  INVITE_ALREADY_USED: 'This invite was already used',
};

// The message for errors that are not an ApiError (for example a network failure).
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

/**
 * /invite/:token
 * Loads the invite, then shows one of three states: loading, error, or the
 * form that sets the first password.
 */
export default function AcceptInvitePage() {
  // Take the token from the URL. For /invite/abc123, token is "abc123".
  const { token } = useParams();
  // { token, invite } after success, { token, error } after a failure.
  // It starts as null, because nothing is loaded yet.
  const [result, setResult] = useState(null);

  // Load the invite after the first render, and again when the token changes.
  useEffect(() => {
    // If the token changes, or React runs the effect twice in development
    // (StrictMode), the old request may finish late. "ignore" stops that
    // late answer from replacing the newer one.
    let ignore = false;

    // getInvite returns a Promise. then() runs on success, catch() runs on failure.
    getInvite(token)
      .then((invite) => {
        // Save the invite, together with the token it belongs to.
        if (!ignore) setResult({ token, invite });
      })
      .catch((error) => {
        // Save the error, together with the token it belongs to.
        if (!ignore) setResult({ token, error });
      });

    // The cleanup function. React calls it before the effect runs again or
    // when the page closes. It marks this old request as "ignore".
    return () => {
      ignore = true;
    };
    // The dependency list: run the effect again only when token changes.
  }, [token]);

  // The result belongs to an older token (or there is none yet): still loading.
  const isLoading = result?.token !== token;

  // Show one of three states. "a && b" renders b only when a is true.
  return (
    <>
      {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
      <title>Accept your invite | SkillForge</title>

      {/* State 1: loading. Show a large spinner with a label for screen readers. */}
      {isLoading && (
        <div className="grid place-items-center py-16">
          <Spinner size="lg" label="Checking your invite" />
        </div>
      )}

      {/* State 2: the invite could not be loaded. */}
      {!isLoading && result.error && (
        <>
          {/* A small berry-red sticker tag over the heading. Ink text keeps strong contrast. */}
          <p className="toon-tag inline-block bg-berry-500/20">Invite problem</p>
          {/* Use the title for the error code, or a general title ("??" gives the fallback). */}
          {/* The rounded display font and ink colour come from index.css. */}
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
            {ERROR_TITLES[result.error.code] ?? 'This invite link does not work'}
          </h1>
          {/* A red alert box. Show the service message only for our own ApiError. */}
          <Alert variant="error" className="mt-6">
            {result.error instanceof ApiError ? result.error.message : UNKNOWN_ERROR}
          </Alert>
          {/* A link that looks like a full-width outline button and goes to /login. */}
          <Link to="/login" className={buttonClasses({ variant: 'outline', fullWidth: true, className: 'mt-6' })}>
            Go to log in
          </Link>
        </>
      )}

      {/* State 3: the invite is valid. Show a welcome and the password form. */}
      {!isLoading && result.invite && (
        <>
          {/* A small grass-green sticker tag over the heading: the invite is good. */}
          <p className="toon-tag inline-block bg-grass-300">You are invited</p>
          {/* split(' ')[0] takes the first word of the name (the first name). */}
          {/* The rounded display font and ink colour come from index.css. */}
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
            Welcome, {result.invite.name.split(' ')[0]}
          </h1>
          <p className="mt-2 text-sm text-slate-600">Create a password to activate your SkillForge account.</p>

          {/* Show the invite data so the user can check it. */}
          <InviteDetails invite={result.invite} className="mt-6" />

          {/* The form gets the token (to accept the invite) and the email */}
          {/* (so a password manager saves the new password with the right email). */}
          <div className="mt-6">
            <AcceptInviteForm token={token} email={result.invite.email} />
          </div>
        </>
      )}
    </>
  );
}
