// useState keeps the answer of the service.
import { useState } from 'react';
// useMutation sends the batch; useQueryClient refreshes the lists after.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The form state.
import { useForm, useWatch } from 'react-hook-form';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextAreaField, TextField } from '@/components/staff';
// The options of the selects.
import { inviteRoleOptionsFor, useInviteOptions } from '@/components/workspace/inviteOptions';
// The role values.
import { ROLES } from '@/constants/roles';
// The logged-in user: an admin or a manager (a manager invites only into their own team).
import { useAuth } from '@/hooks/useAuth';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema of the form (the API checks the same rules again).
import { bulkInviteSchema } from '@/schemas/inviteSchemas';
// The invite service.
import { createInvites } from '@/services/inviteService';

// The id of the form, so the footer button can send it.
const FORM_ID = 'invite-many-form';
// The empty form. "people" is the text of the list; it becomes [{ name, email }] on send.
const EMPTY = { people: '', role: ROLES.EMPLOYEE, departmentId: '', jobTitle: '', managerId: '', trainerId: '' };
// The most people in one batch (the schema says the same).
const MAX_PEOPLE = 50;

/**
 * Turn the text of the list into people. One person per line: "Name, email" (the last comma
 * splits), or "Name email@example.com". Empty lines are skipped.
 * Returns { people: [{ name, email }], badLines: [line numbers that have no email] }.
 */
function parsePeopleList(text) {
  const people = [];
  const badLines = [];
  text.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    // "Name, email": the part after the last comma is the email.
    const comma = line.lastIndexOf(',');
    // No comma and no space: there is no name and email pair on this line.
    if (comma === -1 && !line.includes(' ')) {
      badLines.push(index + 1);
      return;
    }
    // "Name email": the last word with an @ is the email.
    const parts = comma === -1 ? [line.slice(0, line.lastIndexOf(' ')), line.slice(line.lastIndexOf(' ') + 1)] : [line.slice(0, comma), line.slice(comma + 1)];
    const name = parts[0].trim();
    const email = parts[1].trim();
    if (!name || !email.includes('@')) badLines.push(index + 1);
    else people.push({ name, email });
  });
  return { people, badLines };
}

/**
 * Invite many people with the same role, department, job title, manager and trainer (admin, or a manager into their own team).
 * The service checks each person alone: a used email fails only that person. The dialog then
 * lists who was invited and who was not, with the reason.
 */
export default function BulkInviteDialog({ open, onClose }) {
  const queryClient = useQueryClient();
  const options = useInviteOptions(open);
  // A manager invites into their own team (D14): the manager field is their own id and stays hidden.
  const { user } = useAuth();
  const isManagerViewer = user?.role === ROLES.MANAGER;
  const empty = { ...EMPTY, managerId: isManagerViewer ? user.id : '' };
  // The answer: { created: [invite], failed: [{ name, email, message }] }.
  const [result, setResult] = useState(null);
  const { register, handleSubmit, control, reset, setError, clearErrors, formState } = useForm({ mode: 'onTouched', defaultValues: empty });
  const { errors } = formState;
  const role = useWatch({ control, name: 'role' });
  const text = useWatch({ control, name: 'people' });
  const isTraineeRole = role === ROLES.EMPLOYEE;
  // How many people the text has now (shown under the field).
  const preview = parsePeopleList(text ?? '');

  const send = useMutation({
    mutationFn: createInvites,
    onSuccess: (answer) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      setResult(answer);
    },
    onError: (error) => setError(error.field && !error.field.startsWith('people') ? error.field : 'root.server', { type: 'server', message: error.message }),
  });

  /** Check the list and the shared fields with the schema, then send. */
  function submit(values) {
    clearErrors();
    const { people, badLines } = parsePeopleList(values.people);
    // A line without an email: say which line.
    if (badLines.length > 0) {
      setError('people', { type: 'parse', message: `Line ${badLines.join(', ')}: write "Name, email".` });
      return;
    }
    const body = { ...values, people, managerId: isTraineeRole ? values.managerId : null, trainerId: isTraineeRole ? values.trainerId : null };
    const parsed = bulkInviteSchema.safeParse(body);
    if (!parsed.success) {
      // Show each problem at its field; a problem of one person names the person's line.
      for (const issue of parsed.error.issues) {
        const [first, index] = issue.path;
        if (first === 'people' && typeof index === 'number') setError('people', { type: 'schema', message: `${people[index].name} (${people[index].email}): ${issue.message}` });
        else setError(String(first ?? 'root.server'), { type: 'schema', message: issue.message });
      }
      return;
    }
    send.mutate(parsed.data);
  }

  /** Close and start fresh next time. */
  function close() {
    reset(empty);
    setResult(null);
    send.reset();
    onClose();
  }

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={result ? 'Invites made' : 'Invite many people'}
      description={result ? undefined : 'Everyone in the list gets the same role, department, job title, manager and trainer.'}
      footer={
        result ? (
          <StaffButton onClick={close}>Done</StaffButton>
        ) : (
          <>
            <StaffButton variant="secondary" onClick={close} disabled={send.isPending}>Cancel</StaffButton>
            <StaffButton type="submit" form={FORM_ID} loading={send.isPending} disabled={options.loading || Boolean(options.error)}>
              Invite {preview.people.length} {preview.people.length === 1 ? 'person' : 'people'}
            </StaffButton>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4 text-sm" role="status">
          <p className="font-medium text-emerald-800">
            {result.created.length} {result.created.length === 1 ? 'invite was' : 'invites were'} made. Each person gets the link by email. If an email does not arrive, use Resend in the Pending list.
          </p>
          {result.created.length > 0 && (
            <div>
              <p className="font-medium text-zinc-900">Invited ({result.created.length})</p>
              <ul className="mt-1 list-disc pl-5 text-zinc-700">
                {result.created.map((invite) => <li key={invite.id}>{invite.name} · <span className="break-all">{invite.email}</span></li>)}
              </ul>
            </div>
          )}
          {result.failed.length > 0 && (
            <div>
              <p className="font-medium text-red-800">Not invited ({result.failed.length})</p>
              <ul className="mt-1 list-disc pl-5 text-zinc-700">
                {result.failed.map((item, index) => (
                  <li key={`${item.email}-${index}`}>
                    {item.name} · <span className="break-all">{item.email}</span>: {item.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <>
          {options.loading && <LoadingState label="Loading the form…" />}
          {options.error && <ErrorMessage error={options.error} onRetry={options.retry} />}
          {!options.loading && !options.error && (
            <form id={FORM_ID} noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
              <FormError message={errors.root?.server?.message} />
              <TextAreaField
                label="People"
                required
                rows={6}
                placeholder={'Asha Rao, asha.rao@example.com\nMarco Silva, marco.silva@example.com'}
                hint={`One person per line: Name, email. Up to ${MAX_PEOPLE} people. Now: ${preview.people.length}.`}
                error={errors.people?.message}
                {...register('people', { validate: (value) => parsePeopleList(value).people.length > 0 || 'Add at least one person.' })}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <SelectField label="Role" required options={inviteRoleOptionsFor(user?.role)} error={errors.role?.message} {...register('role')} />
                <SelectField label="Department" required placeholder="Choose a department" options={options.departments} error={errors.departmentId?.message} {...register('departmentId')} />
                <TextField label="Job title" required autoComplete="off" error={errors.jobTitle?.message} {...register('jobTitle')} />
                {isTraineeRole && (
                  <>
                    {!isManagerViewer && <SelectField label="Manager" required placeholder="Choose a manager" options={options.managers} error={errors.managerId?.message} {...register('managerId')} />}
                    <SelectField label="Trainer" placeholder="Choose later" options={options.trainers} hint="Optional." error={errors.trainerId?.message} {...register('trainerId')} />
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
