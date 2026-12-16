// useState keeps the invite that was made.
import { useState } from 'react';
// useMutation sends the invite; useQueryClient refreshes the lists after.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The copy icon.
import { Copy } from 'lucide-react';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextField, staffToast } from '@/components/staff';
// The options of the selects and the copy helper.
import { copyInviteLink, inviteRoleOptionsFor, useInviteOptions } from '@/components/workspace/inviteOptions';
// The role values.
import { ROLES } from '@/constants/roles';
// The logged-in user: an admin or a manager (a manager invites only into their own team).
import { useAuth } from '@/hooks/useAuth';
// Dates in words.
import { formatDate } from '@/lib/dates';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { createInviteSchema } from '@/schemas/inviteSchemas';
// The invite service.
import { createInvite } from '@/services/inviteService';

// The id of the form, so the footer button can send it.
const FORM_ID = 'invite-one-form';
// The empty form.
const EMPTY = { name: '', email: '', role: ROLES.EMPLOYEE, departmentId: '', jobTitle: '', managerId: '', trainerId: '' };

/**
 * Invite one person (admin, or a manager into their own team): name, email, role, department, job title;
 * a trainee also gets a manager (required; a manager's own id) and a trainer (optional). The API emails the
 * link (Brevo). An admin also sees the link once, to copy: the server keeps only a hash of it. A manager never gets
 * the link (invitePath is null), because whoever holds it can make the account.
 */
export default function InviteDialog({ open, onClose }) {
  const queryClient = useQueryClient();
  const options = useInviteOptions(open);
  // A manager invites into their own team (D14): the manager field is their own id and stays hidden.
  const { user } = useAuth();
  const isManagerViewer = user?.role === ROLES.MANAGER;
  const empty = { ...EMPTY, managerId: isManagerViewer ? user.id : '' };
  // The invite the service made (the dialog then shows its link).
  const [created, setCreated] = useState(null);
  const { register, handleSubmit, control, reset, setError, formState } = useForm({ resolver: zodResolver(createInviteSchema), mode: 'onTouched', defaultValues: empty });
  const { errors } = formState;
  const role = useWatch({ control, name: 'role' });
  const isTraineeRole = role === ROLES.EMPLOYEE;

  const send = useMutation({
    // Only a trainee has a manager and a trainer.
    mutationFn: (values) => createInvite({ ...values, managerId: isTraineeRole ? values.managerId : null, trainerId: isTraineeRole ? values.trainerId : null }),
    onSuccess: (invite) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      setCreated(invite);
    },
    onError: (error) => {
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Close and start fresh next time. */
  function close() {
    reset(empty);
    setCreated(null);
    send.reset();
    onClose();
  }

  /** Copy the new link and say so. */
  async function copy() {
    if (await copyInviteLink(created.invitePath)) staffToast.success('The invite link is copied.');
    else staffToast.error('The link could not be copied. Select it and copy it by hand.');
  }

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={created ? 'Invite made' : 'Invite one person'}
      description={created ? undefined : 'The person sets their own password when they open the link.'}
      footer={
        created ? (
          <StaffButton onClick={close}>Done</StaffButton>
        ) : (
          <>
            <StaffButton variant="secondary" onClick={close} disabled={send.isPending}>Cancel</StaffButton>
            <StaffButton type="submit" form={FORM_ID} loading={send.isPending} disabled={options.loading || Boolean(options.error)}>Make invite</StaffButton>
          </>
        )
      }
    >
      {created ? (
        <div className="space-y-3 text-sm" role="status">
          <p className="font-medium text-emerald-800">
            {created.name} is invited. The link works until {formatDate(created.expiresAt)}.
          </p>
          {/* The API sends the invite email; when the email failed, the link must go by hand. */}
          {created.emailStatus === 'failed' ? (
            <p className="text-amber-800">
              The invite email to {created.email} did not go out. {created.invitePath ? 'Copy the link and send it yourself.' : 'Check the address, then use Resend in the Pending list, or ask an admin for help.'}
            </p>
          ) : (
            <p className="text-zinc-700">
              We emailed the link to {created.email}. {created.invitePath ? 'You can also copy it now: later lists cannot show it again.' : 'Only they can open it. If it does not arrive, use Resend in the Pending list.'}
            </p>
          )}
          {/* Admins only: the full link, readable and selectable. */}
          {created.invitePath && (
            <>
              <p className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs break-all text-zinc-800">{`${window.location.origin}${created.invitePath}`}</p>
              <StaffButton variant="secondary" leftIcon={Copy} onClick={copy}>Copy link</StaffButton>
            </>
          )}
        </div>
      ) : (
        <>
          {options.loading && <LoadingState label="Loading the form…" />}
          {options.error && <ErrorMessage error={options.error} onRetry={options.retry} />}
          {!options.loading && !options.error && (
            <form id={FORM_ID} noValidate onSubmit={handleSubmit((values) => send.mutate(values))} className="space-y-4">
              <FormError message={errors.root?.server?.message} />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TextField label="Full name" required autoComplete="off" error={errors.name?.message} {...register('name')} />
                <TextField label="Email" type="email" required autoComplete="off" error={errors.email?.message} {...register('email')} />
                <SelectField label="Role" required options={inviteRoleOptionsFor(user?.role)} error={errors.role?.message} {...register('role')} />
                <SelectField label="Department" required placeholder="Choose a department" options={options.departments} error={errors.departmentId?.message} {...register('departmentId')} />
                <TextField label="Job title" required autoComplete="off" error={errors.jobTitle?.message} {...register('jobTitle')} />
                {/* A trainee needs a manager; the trainer is optional (the manager can choose one later). */}
                {isTraineeRole && (
                  <>
                    {!isManagerViewer && <SelectField label="Manager" required placeholder="Choose a manager" options={options.managers} error={errors.managerId?.message} {...register('managerId')} />}
                    <SelectField label="Trainer" placeholder="Choose later" options={options.trainers} hint="Optional. The manager can choose one later." error={errors.trainerId?.message} {...register('trainerId')} />
                  </>
                )}
              </div>
            </form>
          )}
        </>
      )}
    </StaffDialog>
  );
}
