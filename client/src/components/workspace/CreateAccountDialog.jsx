// useState keeps the account that was made and the "show password" choice.
import { useState } from 'react';
// useMutation sends the new account; useQueryClient refreshes the lists after.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The icons of the buttons.
import { Copy, Wand2 } from 'lucide-react';
// The plain kit.
import { CheckboxField, ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextField, staffToast } from '@/components/staff';
// The options of the selects (the same request as the invite forms).
import { INVITE_ROLE_OPTIONS, useInviteOptions } from '@/components/workspace/inviteOptions';
// The role values.
import { ROLES } from '@/constants/roles';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the server checks too.
import { createAccountSchema } from '@/schemas/adminSchemas';
// The admin user service.
import { createAccount } from '@/services/adminUserService';

// The id of the form, so the footer button can send it.
const FORM_ID = 'create-account-form';
// The empty form.
const EMPTY = { name: '', email: '', role: ROLES.EMPLOYEE, departmentId: '', jobTitle: '', managerId: '', trainerId: '', password: '', confirmPassword: '' };
// Letters and digits that are easy to read aloud and type: no 0/O and no 1/l/I.
const READABLE = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A random password like "kT7m-Xw4p-Rb9d-Hq3s": 4 groups of 4, with at least one letter and one digit. */
function suggestPassword() {
  for (;;) {
    // crypto.getRandomValues gives numbers no one can guess (Math.random is not safe for passwords).
    const numbers = crypto.getRandomValues(new Uint32Array(16));
    const characters = Array.from(numbers, (number) => READABLE[number % READABLE.length]);
    const password = [0, 4, 8, 12].map((start) => characters.slice(start, start + 4).join('')).join('-');
    // The server's rules: a letter and a digit. Try again in the rare case one is missing.
    if (/[A-Za-z]/.test(password) && /\d/.test(password)) return password;
  }
}

/**
 * Add one account without an invite (admin only): name, email, role, department, job title; a trainee also
 * gets a manager (required) and a trainer (optional); and the first password. The account is active at once:
 * the person logs in with this email and password. Use it when an invite email cannot reach the person.
 * The dialog then shows the login details once, to copy and give to the person. The server never sends the password.
 */
export default function CreateAccountDialog({ open, onClose }) {
  const queryClient = useQueryClient();
  const options = useInviteOptions(open);
  // The account that was made, and the password typed (to show once, then forget on close).
  const [created, setCreated] = useState(null);
  // Show the password fields as plain text (useful after "Suggest a password").
  const [showPassword, setShowPassword] = useState(false);
  const { register, handleSubmit, control, reset, setError, setValue, formState } = useForm({ resolver: zodResolver(createAccountSchema), mode: 'onTouched', defaultValues: EMPTY });
  const { errors } = formState;
  const role = useWatch({ control, name: 'role' });
  const isTraineeRole = role === ROLES.EMPLOYEE;

  const save = useMutation({
    // Only a trainee has a manager and a trainer. The second password stays in the browser.
    mutationFn: ({ confirmPassword: _confirm, ...values }) =>
      createAccount({ ...values, managerId: isTraineeRole ? values.managerId : null, trainerId: isTraineeRole ? values.trainerId : null }),
    onSuccess: (user, values) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      setCreated({ user, password: values.password });
    },
    onError: (error) => {
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Close, forget the password and start fresh next time. */
  function close() {
    reset(EMPTY);
    setCreated(null);
    setShowPassword(false);
    save.reset();
    onClose();
  }

  /** Fill both password fields with a new random password and show it. */
  function fillPassword() {
    const password = suggestPassword();
    setValue('password', password, { shouldValidate: true, shouldDirty: true });
    setValue('confirmPassword', password, { shouldValidate: true, shouldDirty: true });
    setShowPassword(true);
  }

  /** Copy the login details (address, email, password) and say so. */
  async function copyDetails() {
    const text = `SkillForge login\nAddress: ${window.location.origin}/login\nEmail: ${created.user.email}\nPassword: ${created.password}\nChange your password after you log in.`;
    try {
      await navigator.clipboard.writeText(text);
      staffToast.success('The login details are copied.');
    } catch {
      // The browser refused (no permission, or not a secure page).
      staffToast.error('The details could not be copied. Select them and copy them by hand.');
    }
  }

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={created ? 'Account made' : 'Add an account'}
      description={created ? undefined : 'No invite: the account works at once with the email and password you set here.'}
      footer={
        created ? (
          <StaffButton onClick={close}>Done</StaffButton>
        ) : (
          <>
            <StaffButton variant="secondary" onClick={close} disabled={save.isPending}>Cancel</StaffButton>
            <StaffButton type="submit" form={FORM_ID} loading={save.isPending} disabled={options.loading || Boolean(options.error)}>Add account</StaffButton>
          </>
        )
      }
    >
      {created ? (
        <div className="space-y-3 text-sm" role="status">
          <p className="font-medium text-emerald-800">{created.user.name} can log in now.</p>
          <p className="text-zinc-700">Give these details to the person. This is the only time the password shows: SkillForge does not keep it in a readable form.</p>
          {/* The login details, readable and selectable. */}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800">
            <dt className="text-zinc-500">Address</dt>
            <dd className="break-all">{`${window.location.origin}/login`}</dd>
            <dt className="text-zinc-500">Email</dt>
            <dd className="break-all">{created.user.email}</dd>
            <dt className="text-zinc-500">Password</dt>
            <dd className="break-all">{created.password}</dd>
          </dl>
          <StaffButton variant="secondary" leftIcon={Copy} onClick={copyDetails}>Copy login details</StaffButton>
          <p className="text-zinc-600">Ask the person to change the password after they log in.</p>
        </div>
      ) : (
        <>
          {options.loading && <LoadingState label="Loading the form…" />}
          {options.error && <ErrorMessage error={options.error} onRetry={options.retry} />}
          {!options.loading && !options.error && (
            <form id={FORM_ID} noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-4">
              <FormError message={errors.root?.server?.message} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField label="Full name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
                <TextField label="Email" type="email" required autoComplete="off" hint="The person logs in with this email." error={errors.email?.message} {...register('email')} />
                <SelectField label="Role" required options={INVITE_ROLE_OPTIONS} error={errors.role?.message} {...register('role')} />
                <SelectField label="Department" required placeholder="Choose a department" options={options.departments} error={errors.departmentId?.message} {...register('departmentId')} />
                <TextField label="Job title" required autoComplete="off" error={errors.jobTitle?.message} {...register('jobTitle')} />
                {/* A trainee needs a manager; the trainer is optional (the manager can choose one later). */}
                {isTraineeRole && (
                  <>
                    <SelectField label="Manager" required placeholder="Choose a manager" options={options.managers} error={errors.managerId?.message} {...register('managerId')} />
                    <SelectField label="Trainer" placeholder="Choose later" options={options.trainers} hint="Optional. The manager can choose one later." error={errors.trainerId?.message} {...register('trainerId')} />
                  </>
                )}
              </div>
              {/* The first password: typed twice, or suggested. "new-password" stops the browser from filling the admin's own password. */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  hint="At least 8 characters, with a letter and a number."
                  error={errors.password?.message}
                  {...register('password')}
                />
                <TextField
                  label="Password again"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  error={errors.confirmPassword?.message}
                  {...register('confirmPassword')}
                />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <StaffButton variant="secondary" size="sm" leftIcon={Wand2} onClick={fillPassword}>Suggest a password</StaffButton>
                <CheckboxField label="Show the password" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />
              </div>
            </form>
          )}
        </>
      )}
    </StaffDialog>
  );
}
