// useState keeps the search text.
import { useMemo, useState } from 'react';
// useQuery loads the courses; useMutation assigns one.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// react-hook-form keeps the form; zodResolver checks it with the schema.
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, SearchField, SelectField, StaffButton, StaffDialog, Tag, TextAreaField, TextField, staffToast } from '@/components/staff';
// The priorities.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';
// cn joins class names.
import { cn } from '@/lib/cn';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
import { wsKeys } from '@/lib/workspaceKeys';
// The schema of one assignment (the trainee list is this one trainee).
import { assignCoursesSchema } from '@/schemas/enrollmentSchemas';
// The course list for this trainee and the assign call.
import { assignCourse, listAssignableCourses } from '@/services/enrollmentService';

// The options of the priority menu.
const PRIORITY_OPTIONS = ASSIGNMENT_PRIORITIES.map((item) => ({ value: item.id, label: item.label }));

/**
 * "Add course" on a trainee profile: search the published courses, pick one, set the start date,
 * due date, priority and an instruction. The course goes to the end of the trainee's learning path.
 * Courses the trainee already has or finished cannot be picked (the service says why).
 */
export default function AddCourseDialog({ open, trainee, onClose }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const courses = useQuery({ queryKey: wsKeys.assignableCourses(trainee.id), queryFn: () => listAssignableCourses(trainee.id), enabled: open });
  const { register, handleSubmit, control, setValue, setError, formState } = useForm({
    resolver: zodResolver(assignCoursesSchema),
    mode: 'onTouched',
    // traineeIds: the schema needs the list; it is always this one trainee.
    defaultValues: { courseId: '', traineeIds: [trainee.id], startDate: '', dueDate: '', priority: 'normal', instructions: '' },
  });
  const chosenId = useWatch({ control, name: 'courseId' });
  const { errors } = formState;
  const save = useMutation({
    mutationFn: ({ traineeIds, ...values }) => assignCourse(trainee.id, values),
    onSuccess: (enrollment) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.profile(trainee.id) });
      staffToast.success(`${enrollment.course.title} is added to the learning path of ${trainee.name}.`);
      onClose();
    },
    onError: (error) => setError(error.field && error.field !== 'traineeIds' ? error.field : 'root.server', { type: 'server', message: error.message }),
  });
  // The courses that match the search.
  const visible = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (courses.data?.items ?? []).filter((course) => !text || `${course.title} ${course.categoryLabel}`.toLowerCase().includes(text));
  }, [courses.data, search]);
  const formId = `add-course-${trainee.id}`;

  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      size="lg"
      title={`Add a course for ${trainee.name}`}
      description="The course is added to the end of the learning path. Change the order in the path editor."
      footer={
        <>
          <StaffButton variant="secondary" onClick={onClose}>Cancel</StaffButton>
          <StaffButton type="submit" form={formId} loading={save.isPending} disabled={!chosenId}>
            Add course
          </StaffButton>
        </>
      }
    >
      {courses.isPending && <LoadingState label="Loading the courses…" />}
      {courses.isError && <ErrorMessage error={courses.error} onRetry={() => courses.refetch()} />}
      {courses.data && (
        <form id={formId} noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-4">
          <SearchField label="Search courses" placeholder="Search by title or category" defaultValue="" onChange={setSearch} />
          {/* The course list: one radio button per course. */}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-zinc-800">Course</legend>
            <ul className="max-h-64 divide-y divide-zinc-100 overflow-y-auto rounded-md border border-zinc-200">
              {visible.length === 0 && <li className="px-3 py-3 text-sm text-zinc-500">No course matches.</li>}
              {visible.map((course) => {
                const blocked = course.availability !== 'available';
                return (
                  <li key={course.id}>
                    <label className={cn('flex items-start gap-3 px-3 py-2.5 text-sm', blocked ? 'cursor-not-allowed text-zinc-500' : 'cursor-pointer hover:bg-zinc-50')}>
                      <input
                        type="radio"
                        name="courseId"
                        value={course.id}
                        disabled={blocked}
                        checked={chosenId === course.id}
                        onChange={() => setValue('courseId', course.id, { shouldValidate: true })}
                        className="mt-1 accent-emerald-700"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-zinc-900">{course.title}</span>
                        <span className="block text-xs text-zinc-500">{[course.categoryLabel, `${course.durationMinutes} min`, course.trainer?.name].filter(Boolean).join(' · ')}</span>
                      </span>
                      {blocked && <Tag>{course.availability === 'completed' ? 'Completed' : 'Already assigned'}</Tag>}
                    </label>
                  </li>
                );
              })}
            </ul>
            {errors.courseId && <p className="mt-1 text-sm text-red-700">{errors.courseId.message}</p>}
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <TextField label="Start date" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <TextField label="Due date" type="date" error={errors.dueDate?.message} {...register('dueDate')} />
            <SelectField label="Priority" options={PRIORITY_OPTIONS} error={errors.priority?.message} {...register('priority')} />
          </div>
          <TextAreaField label="Instructions" rows={3} hint="Optional. The trainee sees this note with the course." error={errors.instructions?.message} {...register('instructions')} />
          <FormError message={errors.root?.server?.message} />
        </form>
      )}
    </StaffDialog>
  );
}
