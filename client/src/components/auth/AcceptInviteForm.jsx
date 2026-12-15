// useForm is the main hook of react-hook-form. It tracks the values and errors of a form.
import { useForm } from 'react-hook-form';
// zodResolver lets react-hook-form check the values with a zod schema.
import { zodResolver } from '@hookform/resolvers/zod';
// useNavigate gives a function that moves to another page in code.
import { useNavigate } from 'react-router';
// toast shows a small pop-up message in a corner of the screen.
import toast from 'react-hot-toast';
// An icon component from the lucide-react icon set.
import { UserCheck } from 'lucide-react';
// Shared UI building blocks of this project.
import { Alert, Button, Checkbox, PasswordInput } from '@/components/ui';
// The zod schema with the rules for this form (password length, matching passwords, terms).
import { acceptInviteSchema } from '@/schemas/authSchemas';
// The error class the services throw when the API answers with an error.
import { ApiError } from '@/services/apiError';
// The service function that calls POST on the invite endpoint of the API.
import { acceptInvite } from '@/services/authService';

// The message to show when the error did not come from the API (for example, no network).
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

/** Sets the first password of an invited employee. */
// token: the secret invite token from the URL. email: the email of the invited person.
export default function AcceptInviteForm({ token, email }) {
  // A function to go to another page after a successful submit.
  const navigate = useNavigate();

  // Set up the form.
  // register: connects an input to the form.
  // handleSubmit: wraps our submit function. It validates first and only calls it when all values are valid.
  // setError: puts an error on a field by hand, for example an error that came from the server.
  // errors: the current error of each field. isSubmitting: true while onSubmit is still running.
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    // Use the zod schema to validate the values.
    resolver: zodResolver(acceptInviteSchema),
    // Validate a field the first time it loses focus, then on every change.
    mode: 'onTouched',
    // The starting value of each field.
    defaultValues: { password: '', confirmPassword: '', acceptTerms: false },
  });

  // Runs only after all values passed the zod checks.
  // "async" lets us use "await" to wait for the API answer.
  async function onSubmit(values) {
    // try/catch: if the request fails, the code jumps to "catch".
    try {
      // Send the password, the repeated password and the accepted policy: the server checks them again.
      // Wait for the answer and take the user object out of it.
      const { user } = await acceptInvite({ token, password: values.password, confirmPassword: values.confirmPassword, acceptTerms: values.acceptTerms });
      // Tell the person that it worked.
      toast.success('Your account is ready. Log in to see your training.');
      // replace: the invite link is used now, so Back must not return to it.
      // state: send the email to the login page, so the email field starts filled.
      navigate('/login', { replace: true, state: { email: user.email } });
    } catch (error) {
      // The API said which field is wrong: show the message under that field and focus it.
      if (error instanceof ApiError && error.field) {
        setError(error.field, { message: error.message }, { shouldFocus: true });
        // Stop here, so the general error below is not set too.
        return;
      }
      // Any other error: show it at the top of the form.
      // "root.server" is a form-wide error that does not belong to one field.
      setError('root.server', { message: error instanceof ApiError ? error.message : UNKNOWN_ERROR });
    }
  }

  // noValidate turns off the browser's own validation, because zod does it.
  // onSubmit: handleSubmit validates first, then calls our onSubmit.
  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
      {/* Show the form-wide error only when there is one. "&&" renders nothing when the left side is false. */}
      {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

      {/* Lets password managers save the new password with the right email. */}
      {/* It is hidden and readOnly, so the person never sees or changes it. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />

      {/* The new password. autoComplete "new-password" asks password managers to suggest a strong one. */}
      {/* error: the message to show under the field. {...register('password')} connects the input to the form. */}
      <PasswordInput
        label="Create a password"
        autoComplete="new-password"
        hint="At least 8 characters, with a letter and a number."
        required
        error={errors.password?.message}
        {...register('password')}
      />

      {/* The same password again. The zod schema checks that both match. */}
      <PasswordInput
        label="Confirm password"
        autoComplete="new-password"
        required
        error={errors.confirmPassword?.message}
        {...register('confirmPassword')}
      />

      {/* The person must tick this box. The zod schema makes it required. */}
      <Checkbox
        label="I accept the SkillForge acceptable use policy and privacy notice."
        error={errors.acceptTerms?.message}
        {...register('acceptTerms')}
      />

      {/* The submit button. While the request runs, isLoading shows a spinner and the loadingText. */}
      {/* rightIcon: the icon component to draw after the text. */}
      <Button
        type="submit"
        size="lg"
        fullWidth
        isLoading={isSubmitting}
        loadingText="Activating account"
        rightIcon={UserCheck}
      >
        Activate account
      </Button>
    </form>
  );
}
