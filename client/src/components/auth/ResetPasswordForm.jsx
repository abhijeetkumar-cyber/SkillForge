// useForm manages the form: values, validation and the submit state.
import { useForm } from 'react-hook-form';
// zodResolver connects a zod schema to react-hook-form.
import { zodResolver } from '@hookform/resolvers/zod';
// Link changes the page without a reload; useNavigate changes it from code.
import { Link, useNavigate } from 'react-router';
// toast shows a short message in a corner of the screen.
import toast from 'react-hot-toast';
// The icon on the submit button.
import { KeyRound } from 'lucide-react';
// Parts of the UI kit.
import { Alert, Button, PasswordInput, buttonClasses } from '@/components/ui';
// The rules of the form: the password rules and the match check.
import { resetPasswordSchema } from '@/schemas/authSchemas';
// The error class the API client throws.
import { ApiError } from '@/services/apiError';
// The real API call: POST /api/auth/password/reset.
import { resetPassword } from '@/services/passwordResetService';

// The message for errors that do not come from the API.
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

/**
 * Sets a new password with the token from the reset email.
 * The server checks the link when the form is sent (there is no check before).
 */
export default function ResetPasswordForm({ token }) {
  // Used to open the login page after a successful reset.
  const navigate = useNavigate();

  // Set up the form: zod checks it, errors show after a field was left.
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(resetPasswordSchema), mode: 'onTouched', defaultValues: { password: '', confirmPassword: '' } });

  // The link is used, expired or unknown: true after the API said so.
  const linkInvalid = errors.root?.server?.type === 'RESET_LINK_INVALID';

  // Runs after zod accepted the values.
  async function onSubmit(values) {
    try {
      // Send the token and both passwords. The API ends every session of the account.
      await resetPassword({ token, ...values });
      toast.success('Your password is changed. Log in with the new password.');
      // "replace": Back does not return to the used link.
      navigate('/login', { replace: true });
    } catch (error) {
      // A field error (for example a weak password): show it under that field.
      if (error instanceof ApiError && error.field) {
        setError(error.field, { message: error.message }, { shouldFocus: true });
        return;
      }
      // Any other error at the top. The type keeps the error code, to show the "new link" button.
      setError('root.server', { type: error instanceof ApiError ? error.code : 'UNKNOWN', message: error instanceof ApiError ? error.message : UNKNOWN_ERROR });
    }
  }

  // The form: two password fields and the submit button.
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
      {/* The form-wide error, only when there is one. */}
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

      {/* A bad link cannot be fixed on this page: offer a new one. */}
      {linkInvalid && (
        <Link to="/forgot-password" className={buttonClasses({ variant: 'outline', fullWidth: true })}>
          Ask for a new link
        </Link>
      )}

      {/* The new password. autoComplete "new-password" lets password managers suggest a strong one. */}
      <PasswordInput
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        required
        error={errors.password?.message}
        {...register('password')}
      />

      {/* The same password again. The schema checks that both match. */}
      <PasswordInput label="Confirm new password" autoComplete="new-password" required error={errors.confirmPassword?.message} {...register('confirmPassword')} />

      {/* The submit button, with a spinner while the request runs. */}
      <Button type="submit" size="lg" fullWidth isLoading={isSubmitting} loadingText="Saving password" rightIcon={KeyRound}>
        Save new password
      </Button>
    </form>
  );
}
