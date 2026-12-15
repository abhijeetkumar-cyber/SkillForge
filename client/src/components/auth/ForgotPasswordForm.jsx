// useState keeps the "email sent" state of the form.
import { useState } from 'react';
// useForm manages the form: values, validation and the submit state.
import { useForm } from 'react-hook-form';
// zodResolver connects a zod schema to react-hook-form.
import { zodResolver } from '@hookform/resolvers/zod';
// Link is a router link: it changes the page without a full reload.
import { Link } from 'react-router';
// Icons: a mail symbol in the email field and on the button, an arrow for "back".
import { ArrowLeft, Mail, Send } from 'lucide-react';
// Parts of the UI kit.
import { Alert, Button, Input, buttonClasses } from '@/components/ui';
// The rules of the form (a valid email).
import { forgotPasswordSchema } from '@/schemas/authSchemas';
// The error class the API client throws.
import { ApiError } from '@/services/apiError';
// The real API call: POST /api/auth/password/forgot.
import { requestPasswordReset } from '@/services/passwordResetService';

// The message for errors that do not come from the API (for example a bug).
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

/**
 * Asks for the email of the account and sends a reset link.
 * The answer is the same whether the email has an account or not, so the
 * form cannot be used to find out who has an account.
 */
export default function ForgotPasswordForm() {
  // null until the request worked; then the message the API sent.
  const [sentMessage, setSentMessage] = useState(null);

  // Set up the form: zod checks it, errors show after a field was left ("onTouched").
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(forgotPasswordSchema), mode: 'onTouched', defaultValues: { email: '' } });

  // Runs after zod accepted the values.
  async function onSubmit(values) {
    try {
      // Ask the API to send the link; keep its neutral message to show it.
      const answer = await requestPasswordReset(values);
      setSentMessage(answer.message);
    } catch (error) {
      // The API named a field (for example "email"): show the message under it.
      if (error instanceof ApiError && error.field) {
        setError(error.field, { message: error.message }, { shouldFocus: true });
        return;
      }
      // Any other error: show it at the top of the form.
      setError('root.server', { message: error instanceof ApiError ? error.message : UNKNOWN_ERROR });
    }
  }

  // After a successful request: the message and a way back to the login page.
  if (sentMessage) {
    return (
      <div className="grid gap-5" role="status">
        {/* The success box with the API's neutral message. */}
        <Alert variant="success">{sentMessage}</Alert>
        {/* What to do next, in short steps. */}
        <p className="text-sm text-slate-600">The link works once, for 60 minutes. Check your spam folder if you do not see the email.</p>
        {/* Back to the login page, styled as a full-width outline button. */}
        <Link to="/login" className={buttonClasses({ variant: 'outline', fullWidth: true })}>
          Back to log in
        </Link>
      </div>
    );
  }

  // The form: one email field and the send button.
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
      {/* The form-wide error, only when there is one. */}
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

      {/* The email of the account. autoComplete lets the browser fill in a saved email. */}
      <Input
        label="Email"
        type="email"
        inputMode="email"
        autoComplete="email"
        leftIcon={Mail}
        required
        error={errors.email?.message}
        {...register('email')}
      />

      {/* The send button. While the request runs, it shows a spinner and the loadingText. */}
      <Button type="submit" size="lg" fullWidth isLoading={isSubmitting} loadingText="Sending link" rightIcon={Send}>
        Send reset link
      </Button>

      {/* A quiet link back to the login page. */}
      <Link to="/login" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'justify-self-center' })}>
        {/* The arrow is decoration, so screen readers skip it. */}
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to log in
      </Link>
    </form>
  );
}
