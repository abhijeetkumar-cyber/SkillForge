// useEffect fills the form when the dialog opens; useMemo filters the trainee list; useState keeps the search text.
import { useEffect, useMemo, useState } from 'react';
// useQuery loads the trainees; useMutation saves; useQueryClient refreshes the workspace lists.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state, the watched member list and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { CheckboxField, ErrorMessage, FormError, LoadingState, SearchField, StaffButton, StaffDialog, TextAreaField, TextField, staffToast } from '@/components/staff';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { groupSchema } from '@/schemas/groupSchemas';
// The trainees the viewer manages (the only people a group can have).
import { listAssignableTrainees } from '@/services/enrollmentService';
// The group service.
import { createGroup, updateGroup } from '@/services/groupService';

// The id of the form, so the dialog's footer button can send it.
const FORM_ID = 'group-form';

/**
 * Create a group, or edit one (group: { id, name, description }, memberIds: the current members).
 * The members are ticked from the trainees the viewer manages. onSaved(group) runs after a save.
 */
export default function GroupFormDialog({ open, onClose, group = null, memberIds = [], onSaved }) {
  const queryClient = useQueryClient();
  // The text of the member search.
  const [search, setSearch] = useState('');
  // The trainees that can join a group of this viewer.
  const trainees = useQuery({ queryKey: wsKeys.assignableTrainees, queryFn: listAssignableTrainees, enabled: open });
  const { register, handleSubmit, control, setValue, setError, reset, formState } = useForm({
    resolver: zodResolver(groupSchema),
    mode: 'onTouched',
    defaultValues: { name: '', description: '', memberIds: [] },
  });
  // Each time the dialog opens: an edit starts with the group's values; a new group starts empty.
  useEffect(() => {
    if (open) reset({ name: group?.name ?? '', description: group?.description ?? '', memberIds });
    // memberIds is a new array on each render of the parent, so only open and the group id start a reset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, group?.id]);
  const { errors } = formState;
  // The ticked members, to draw the checkboxes.
  const chosen = useWatch({ control, name: 'memberIds' }) ?? [];
  const save = useMutation({
    // Create or update, by whether a group was given.
    mutationFn: (values) => (group ? updateGroup(group.id, values) : createGroup(values)),
    onSuccess: (saved) => {
      // Every workspace list may show this group (groups, group page, assignments filter).
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(group ? 'Group saved.' : `Group “${saved.name}” created.`);
      close();
      onSaved?.(saved);
    },
    onError: (error) => {
      // A field error goes to its field; anything else to the top of the form.
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });
  // The trainees that match the search.
  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (trainees.data?.items ?? []).filter((person) => !text || [person.name, person.employeeId ?? '', person.jobTitle, person.department?.name ?? ''].some((value) => value.toLowerCase().includes(text)));
  }, [trainees.data, search]);
  // Members that are no longer in the viewer's list (for example, a deactivated trainee) stay listed by id count.
  const hiddenMembers = chosen.filter((id) => !(trainees.data?.items ?? []).some((person) => person.id === id)).length;

  /** Close and start fresh next time. */
  function close() {
    reset();
    setSearch('');
    save.reset();
    onClose();
  }

  /** Tick or untick one trainee. */
  function toggle(id, checked) {
    const next = checked ? [...new Set([...chosen, id])] : chosen.filter((value) => value !== id);
    setValue('memberIds', next, { shouldDirty: true, shouldValidate: true });
  }

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={group ? 'Edit group' : 'Create group'}
      description="A group holds trainees you manage, so you can assign courses to all of them at once."
      footer={
        <>
          <StaffButton variant="secondary" onClick={close}>Cancel</StaffButton>
          <StaffButton type="submit" form={FORM_ID} loading={save.isPending}>{group ? 'Save group' : 'Create group'}</StaffButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-4">
        <FormError message={errors.root?.server?.message} />
        <TextField label="Group name" required error={errors.name?.message} {...register('name')} />
        <TextAreaField label="Description" rows={3} hint="Optional. Who is in the group and why." error={errors.description?.message} {...register('description')} />
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium text-zinc-900">
            Members <span className="font-normal text-zinc-500">({chosen.length} chosen)</span>
          </legend>
          {trainees.isPending && <LoadingState label="Loading your trainees…" />}
          {trainees.isError && <ErrorMessage error={trainees.error} onRetry={() => trainees.refetch()} />}
          {trainees.data && (
            <>
              <SearchField label="Search trainees" placeholder="Search by name, ID, job or department" defaultValue="" onChange={setSearch} />
              {trainees.data.items.length === 0 && <p className="text-sm text-zinc-600">You have no active trainees to add yet.</p>}
              {/* A scrolling list, so a long team does not make the dialog very tall. */}
              <ul className="max-h-64 space-y-2 overflow-y-auto rounded-md border border-zinc-200 p-3">
                {visible.map((person) => (
                  <li key={person.id}>
                    <CheckboxField
                      label={person.name}
                      hint={[person.employeeId, person.jobTitle, person.department?.name].filter(Boolean).join(' · ')}
                      checked={chosen.includes(person.id)}
                      onChange={(event) => toggle(person.id, event.target.checked)}
                    />
                  </li>
                ))}
                {visible.length === 0 && trainees.data.items.length > 0 && <li className="text-sm text-zinc-600">No trainee matches the search.</li>}
              </ul>
              {hiddenMembers > 0 && <p className="text-xs text-zinc-500">{hiddenMembers} member(s) are not in your list of active trainees. They stay in the group.</p>}
            </>
          )}
          {errors.memberIds?.message && <p className="text-sm text-red-700">{errors.memberIds.message}</p>}
        </fieldset>
      </form>
    </StaffDialog>
  );
}
