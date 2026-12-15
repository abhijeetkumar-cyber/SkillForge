// useForm is the main hook of react-hook-form. It tracks the values and errors of a form.
import { useForm } from 'react-hook-form';
// zodResolver lets react-hook-form check the values with a zod schema.
import { zodResolver } from '@hookform/resolvers/zod';
// Link is a router link (the "Forgot password?" link). useLocation reads the current URL and its state. useNavigate moves to another page in code.
import { Link, useLocation, useNavigate } from 'react-router';
// toast shows a small pop-up message in a corner of the screen.
import toast from 'react-hot-toast';
// Icons from the lucide-react icon set.
import { LogIn, Mail } from 'lucide-react';
// lazy loads a component only when it first renders; Suspense shows nothing while it loads.
import { Suspense, lazy } from 'react';
// Shared UI building blocks of this project. buttonClasses styles a link like a button.
import { Alert, Button, Input, PasswordInput, buttonClasses } from '@/components/ui';
// Our hook that reads the login session from the auth context.
import { useAuth } from '@/hooks/useAuth';
// The zod schema with the rules for the login fields.
import { loginSchema } from '@/schemas/authSchemas';
// The error class the services throw when the API answers with an error.
import { ApiError } from '@/services/apiError';
// The service function that calls POST /api/auth/login.
import { login } from '@/services/authService';
// The home page of each role, for the first page after login.
import { returnPathFor } from '@/constants/portal';

// The message to show when the error did not come from the API (for example, no network).
const UNKNOWN_ERROR = 'Something went wrong. Check your connection and try again.';

// The demo account buttons, only in development (npm run dev, against the seeded local database).
// In a production build import.meta.env.DEV is false, so Vite drops this import and the file is not in the bundle.
const DemoAccounts = import.meta.env.DEV ? lazy(() => import('@/components/auth/DemoAccounts')) : null;

export default function LoginForm() {
  // A function to go to another page after the login.
  const navigate = useNavigate();
  // The current location. Its "state" can hold data that the previous page sent.
  const location = useLocation();
  // signIn keeps the user in the auth context.
  const { signIn } = useAuth();

  // Set up the form.
  // register: connects an input to the form.
  // handleSubmit: wraps our submit function. It validates first and only calls it when all values are valid.
  // setError: puts an error on a field (or on the whole form) by hand.
  // setValue: changes a field value in code. clearErrors: removes all errors.
  // errors: the current error of each field. isSubmitting: true while onSubmit is still running.
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    // Use the zod schema to validate the values.
    resolver: zodResolver(loginSchema),
    // Validate a field the first time it loses focus, then on every change.
    mode: 'onTouched',
    // After an invite is accepted, AcceptInviteForm sends the new email in the navigation state.
    // Without that state the email field starts empty.
    defaultValues: { email: location.state?.email ?? '', password: '' },
  });

  // Runs only after both fields passed the zod checks.
  async function onSubmit(values) {
    // try/catch: if the request fails, the code jumps to "catch".
    try {
      // Send the email and password. The API sets the session cookie and sends the user.
      const { user } = await login(values);
      // Keep the user, so the whole app knows who is logged in.
      signIn(user);
      // Greet the person by first name: split the full name at spaces and take the first part.
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      // Back to the page that asked for the login when this role may open it, or else to the
      // home page of the role (trainee: /dashboard; admin, manager and trainer: /workspace).
      // replace: the login page is removed from history, so Back does not return to it.
      navigate(returnPathFor(user, location.state?.from), { replace: true });
    } catch (error) {
      // Show the error at the top of the form. "root.server" is a form-wide error.
      // For safety the API gives one message for a wrong email or a wrong password.
      setError('root.server', { message: error instanceof ApiError ? error.message : UNKNOWN_ERROR });
    }
  }

  // Called when a demo account button is clicked. It fills both fields.
  function fillDemoAccount({ email, password }) {
    // Remove old errors, like a server error from an earlier try.
    clearErrors();
    // Put the values in the fields and validate them right away.
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  }

  // A grid with the form on top and the demo accounts under it.
  return (
    <div className="grid gap-8">
      {/* noValidate turns off the browser's own validation, because zod does it. */}
      {/* onSubmit: handleSubmit validates first, then calls our onSubmit. */}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="grid gap-5">
        {/* Show the form-wide error only when there is one. */}
        {errors.root?.server && <Alert variant="error">{errors.root.server.message}</Alert>}

        {/* The email field. inputMode "email" shows an email keyboard on phones. */}
        {/* autoComplete lets the browser fill in a saved email. leftIcon draws a mail icon inside the field. */}
        {/* {...register('email')} adds name, ref, onChange and onBlur, so the form can track this input. */}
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

        {/* The password field. autoComplete "current-password" lets password managers fill it. */}
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          required
          error={errors.password?.message}
          {...register('password')}
        />

        {/* A quiet link to the page that sends a reset link by email. justify-self-end puts it on the right. */}
        <Link to="/forgot-password" className={buttonClasses({ variant: 'ghost', size: 'sm', className: '-mt-3 justify-self-end' })}>
          Forgot password?
        </Link>

        {/* The submit button. While the request runs, isLoading shows a spinner and "Logging in". */}
        <Button type="submit" size="lg" fullWidth isLoading={isSubmitting} loadingText="Logging in" rightIcon={LogIn}>
          Log in
        </Button>
      </form>

      {/* The demo buttons, development only. We pass fillDemoAccount, so a click fills this form. */}
      {DemoAccounts && (
        <Suspense fallback={null}>
          <DemoAccounts onSelect={fillDemoAccount} />
        </Suspense>
      )}
    </div>
  );
}
