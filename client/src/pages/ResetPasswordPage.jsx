// useParams reads the ":token" part of the address.
import { useParams } from 'react-router';
// The form that saves the new password.
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';

/** /reset-password/:token: choose a new password. The link comes from the reset email. */
export default function ResetPasswordPage() {
  // The token in the link, for example /reset-password/q3Vb... → "q3Vb...".
  const { token } = useParams();

  // The <>...</> fragment groups elements without adding an extra HTML element.
  return (
    <>
      {/* The browser tab text. */}
      <title>Choose a new password | SkillForge</title>
      {/* A small gold label over the heading. */}
      <p className="grove-eyebrow">Account help</p>
      {/* The page heading and a short line under it. */}
      <h1 className="mt-2 text-3xl sm:text-4xl">Choose a new password</h1>
      <p className="mt-2 text-sm text-slate-600">After you save it, every device that is logged in to your account is logged out.</p>

      {/* The form gets the token, to send it with the new password. */}
      {/* key: a new link (another token) starts a fresh form. */}
      <div className="mt-8">
        <ResetPasswordForm key={token} token={token} />
      </div>
    </>
  );
}
