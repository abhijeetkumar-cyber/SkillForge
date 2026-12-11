// useMemo filters the trainee list; useState keeps the search and the result.
import { useMemo, useState } from 'react';
// useQuery loads the trainees; useMutation assigns; useQueryClient refreshes the lists after.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SelectField, StaffButton, StaffDialog, TextAreaField, TextField } from '@/components/staff';
// The priorities.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
// The workspace query keys (the lists of the workspace pages refresh too).
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { assignCoursesSchema } from '@/schemas/enrollmentSchemas';
// The assignment service.
import { assignCourseToTrainees, listAssignableTrainees } from '@/services/enrollmentService';

// The options of the priority select.
const PRIORITY_OPTIONS = ASSIGNMENT_PRIORITIES.map((item) => ({ value: item.id, label: item.label }));

/**
 * Assign a published course to one or more of the trainer's trainees, with a start date, a due date,
 * a priority and a note. The service skips trainees who already have the course and says why.
 */
export default function AssignCourseDialog({ open, course, onClose }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  // The answer of the service: who got the course, who was skipped.
  const [result, setResult] = useState(null);
  const trainees = useQuery({ queryKey: queryKeys.assignableTrainees, queryFn: listAssignableTrainees, enabled: open });
  const { register, handleSubmit, control, setValue, setError, reset, formState } = useForm({
    resolver: zodResolver(assignCoursesSchema),
    defaultValues: { courseId: course.id, traineeIds: [], startDate: '', dueDate: '', priority: 'normal', instructions: '' },
  });
  const chosen = useWatch({ control, name: 'traineeIds' });
  const { errors } = formState;
  const assign = useMutation({
    mutationFn: assignCourseToTrainees,
    onSuccess: (answer) => {
      setResult(answer);
      queryClient.invalidateQueries({ queryKey: queryKeys.courseAssignments(course.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseAll(course.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseLists });
      queryClient.invalidateQueries({ queryKey: queryKeys.trainerOverview });
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
    },
    onError: (error) => {
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });
  // The trainees that match the search.
  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (trainees.data?.items ?? []).filter((person) => !text || [person.name, person.employeeId ?? '', person.jobTitle, person.department?.name ?? ''].some((value) => value.toLowerCase().includes(text)));
  }, [trainees.data, search]);

  /** Close and start fresh next time. */
  function close() {
    reset();
    setResult(null);
    setSearch('');
    assign.reset();
    onClose();
  }

  /** Tick or untick every trainee in the filtered list. */
  function toggleAll(checked) {
    const ids = new Set(chosen);
    for (const person of visible) (checked ? ids.add(person.id) : ids.delete(person.id));
    setValue('traineeIds', [...ids], { shouldDirty: true });
  }

  const allVisibleChosen = visible.length > 0 && visible.every((person) => chosen.includes(person.id));

  return (
    <StaffDialog
      open={open}
      onClose={close}
      size="lg"
      title={`Assign “${course.title}”`}
      description="Trainees see the course on their dashboard."
      footer={
        result ? (
          <StaffButton onClick={close}>Done</StaffButton>
        ) : (
          <>
            <StaffButton variant="secondary" onClick={close} disabled={assign.isPending}>Cancel</StaffButton>
            <StaffButton type="submit" form="assign-course-form" loading={assign.isPending}>
              Assign to {chosen.length} {chosen.length === 1 ? 'trainee' : 'trainees'}
            </StaffButton>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-3 text-sm" role="status">
          <p className="font-medium text-emerald-800">Assigned to {result.assigned.length} {result.assigned.length === 1 ? 'trainee' : 'trainees'}.</p>
          {result.skipped.length > 0 && (
            <div>
              <p className="font-medium text-zinc-900">Skipped ({result.skipped.length})</p>
              <ul className="mt-1 list-disc pl-5 text-zinc-700">
                {result.skipped.map((item) => <li key={item.trainee.id}>{item.trainee.name}: {item.reason}</li>)}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <form id="assign-course-form" noValidate onSubmit={handleSubmit((values) => assign.mutate(values))} className="space-y-4">
          <FormError message={errors.root?.server?.message} />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-zinc-800">Trainees<span className="ml-0.5 text-red-700" aria-hidden="true">*</span></legend>
            <TextField aria-label="Search trainees" placeholder="Search by name, ID, job or department" value={search} onChange={(event) => setSearch(event.target.value)} />
            {trainees.isPending && <LoadingState label="Loading trainees…" />}
            {trainees.isError && <ErrorMessage error={trainees.error} onRetry={() => trainees.refetch()} />}
            {trainees.data && (
              <div className="max-h-64 overflow-y-auto rounded-md border border-zinc-200">
                <label className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-2 text-sm font-medium">
                  <input type="checkbox" className="size-4 accent-emerald-700" checked={allVisibleChosen} onChange={(event) => toggleAll(event.target.checked)} disabled={visible.length === 0} />
                  Select all shown ({visible.length})
                </label>
                {visible.length === 0 && <p className="px-3 py-4 text-sm text-zinc-600">No trainees match.</p>}
                {visible.map((person) => (
                  <label key={person.id} className="flex items-center gap-3 border-b border-zinc-100 px-3 py-2 text-sm last:border-0 hover:bg-zinc-50">
                    <input type="checkbox" value={person.id} className="size-4 accent-emerald-700" {...register('traineeIds')} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-zinc-900">{person.name}</span>
                      <span className="block text-xs text-zinc-500">{[person.employeeId, person.jobTitle, person.department?.name].filter(Boolean).join(' · ')}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
            {errors.traineeIds?.message && <p className="text-xs font-medium text-red-700">{errors.traineeIds.message}</p>}
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField label="Start date" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <TextField label="Due date" type="date" error={errors.dueDate?.message} {...register('dueDate')} />
            <SelectField label="Priority" options={PRIORITY_OPTIONS} error={errors.priority?.message} {...register('priority')} />
          </div>
          <TextAreaField label="Instructions" rows={3} hint="Optional. A note the trainees see with the course." error={errors.instructions?.message} {...register('instructions')} />
        </form>
      )}
    </StaffDialog>
  );
}
