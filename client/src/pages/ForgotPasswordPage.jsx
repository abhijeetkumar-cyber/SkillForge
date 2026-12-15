// The email form that asks for a reset link.
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

/** /forgot-password: ask for a password reset link. It shows inside AuthLayout. */
export default function ForgotPasswordPage() {
  // The <>...</> fragment groups elements without adding an extra HTML element.
  return (
    <>
      {/* React 19 moves a <title> element into the page <head>: the browser tab text. */}
      <title>Forgot password | SkillForge</title>
      {/* A small gold label over the heading, as on the login page. */}
      <p className="grove-eyebrow">Account help</p>
      {/* The page heading and a short line under it. */}
      <h1 className="mt-2 text-3xl sm:text-4xl">Forgot your password?</h1>
      <p className="mt-2 text-sm text-slate-600">Enter the email of your account. We send you a link to choose a new password.</p>

      {/* The form, with space above it. */}
      <div className="mt-8">
        <ForgotPasswordForm />
      </div>
    </>
  );
}
