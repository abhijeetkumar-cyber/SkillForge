// useEffect ticks every member once the group loads; useMemo filters the courses; useRef remembers that; useState keeps the step.
import { useEffect, useMemo, useRef, useState } from 'react';
// Link goes back to the group; useParams reads the group id.
import { Link, useParams } from 'react-router';
// useQuery loads the group and the courses; useMutation assigns; useQueryClient refreshes the lists.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state, the course list and the schema bridge.
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The icons.
import { ArrowDown, ArrowUp, Check } from 'lucide-react';
// The plain kit.
import {
  CheckboxField,
  ErrorMessage,
  FormError,
  LoadingState,
  PageHeader,
  Panel,
  SearchField,
  SelectField,
  StaffButton,
  Tag,
  TextAreaField,
  TextField,
  staffButtonClasses,
  staffToast,
  table,
} from '@/components/staff';
// The priorities and their labels.
import { ASSIGNMENT_PRIORITIES, ASSIGNMENT_PRIORITY_LABELS } from '@/constants/courses';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names; dates in words.
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { groupAssignSchema } from '@/schemas/groupSchemas';
// The group service and the published course list.
import { assignCoursesToGroup, getGroup } from '@/services/groupService';
import { listCatalogue } from '@/services/workspaceService';

// The four steps, in order.
const STEPS = [
  { id: 1, label: 'Choose courses' },
  { id: 2, label: 'Order and dates' },
  { id: 3, label: 'Priority and members' },
  { id: 4, label: 'Review and confirm' },
];
// The options of the priority select.
const PRIORITY_OPTIONS = ASSIGNMENT_PRIORITIES.map((item) => ({ value: item.id, label: item.label }));

/** A "YYYY-MM-DD" date in words, or "—". */
function dateText(value) {
  return value ? formatDate(`${value}T12:00:00`) : '—';
}

/**
 * Assign courses to a group (/workspace/groups/:groupId/assign): a wizard of four steps.
 * 1 choose published courses, 2 put them in order and set each one's dates and note,
 * 3 choose the priority and the members (every member at first), 4 review, then confirm.
 * The service adds each course at the end of each member's path, marked "Group". A member who
 * already has a course is skipped: their own entry stays. The result lists both.
 */
export default function GroupAssignPage() {
  const { groupId } = useParams();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  // The answer of the service after Confirm: { assigned, skipped }.
  const [result, setResult] = useState(null);
  const [search, setSearch] = useState('');
  const groupQuery = useQuery({ queryKey: wsKeys.group(groupId), queryFn: () => getGroup(groupId) });
  const catalogue = useQuery({ queryKey: wsKeys.catalogue({}), queryFn: () => listCatalogue({}) });
  const { register, handleSubmit, control, setValue, setError, trigger, getValues, formState } = useForm({
    resolver: zodResolver(groupAssignSchema),
    mode: 'onTouched',
    defaultValues: { courses: [], priority: 'normal', traineeIds: [] },
  });
  const { errors } = formState;
  // The chosen courses, in order; move() changes the order.
  const { fields, append, remove, move } = useFieldArray({ control, name: 'courses' });
  const chosenIds = (useWatch({ control, name: 'courses' }) ?? []).map((item) => item.courseId);
  const traineeIds = useWatch({ control, name: 'traineeIds' }) ?? [];
  const priority = useWatch({ control, name: 'priority' });
  // Tick every active member once, when the group first loads.
  const membersSet = useRef(false);
  useEffect(() => {
    if (!groupQuery.data || membersSet.current) return;
    membersSet.current = true;
    setValue('traineeIds', groupQuery.data.members.filter((member) => member.accountStatus === 'active').map((member) => member.id));
  }, [groupQuery.data, setValue]);
  // The course titles by id, for steps 2 and 4.
  const titles = useMemo(() => new Map((catalogue.data?.items ?? []).map((course) => [course.id, course.title])), [catalogue.data]);
  // The courses that match the search.
  const visibleCourses = useMemo(() => {
    const text = search.trim().toLowerCase();
    return (catalogue.data?.items ?? []).filter((course) => !text || `${course.title} ${course.categoryLabel}`.toLowerCase().includes(text));
  }, [catalogue.data, search]);
  const assign = useMutation({
    mutationFn: (values) => assignCoursesToGroup(groupId, values),
    onSuccess: (answer) => {
      setResult(answer);
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`${answer.assigned.length} assignment(s) made.`);
    },
    onError: (error) => {
      // "courses.0.courseId" and the like: show it at the top; the review step lists the courses.
      if (error.field === 'traineeIds') setError('traineeIds', { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  /** Tick or untick a course in step 1 (a new course goes to the end of the order). */
  function toggleCourse(courseId, checked) {
    if (checked) append({ courseId, startDate: '', dueDate: '', instructions: '' });
    else remove(getValues('courses').findIndex((item) => item.courseId === courseId));
  }

  /** Tick or untick a member in step 3. */
  function toggleMember(id, checked) {
    const next = checked ? [...new Set([...traineeIds, id])] : traineeIds.filter((value) => value !== id);
    setValue('traineeIds', next, { shouldValidate: true });
  }

  /** Check the fields of this step, then go on. */
  async function next() {
    const fieldsOfStep = { 1: ['courses'], 2: ['courses'], 3: ['priority', 'traineeIds'] }[step];
    if (await trigger(fieldsOfStep)) setStep(step + 1);
  }

  if (groupQuery.isPending || catalogue.isPending) return <LoadingState label="Loading the group and the courses…" />;
  if (groupQuery.isError) return <ErrorMessage error={groupQuery.error} onRetry={() => groupQuery.refetch()} title="This group could not be loaded." />;
  if (catalogue.isError) return <ErrorMessage error={catalogue.error} onRetry={() => catalogue.refetch()} title="The courses could not be loaded." />;

  const { group, members, permissions } = groupQuery.data;
  const header = (
    <PageHeader
      title={`Assign courses to ${group.name}`}
      description="Every chosen member gets each course at the end of their learning path, marked as a group course. Members who already have a course keep their own entry."
      back={{ to: wsPath.group(group.id), label: group.name }}
    />
  );

  // The group cannot get courses (archived, or no members).
  if (!permissions.canAssign) {
    return (
      <div className="space-y-6">
        <title>{`Assign courses to ${group.name} | SkillForge`}</title>
        {header}
        <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {group.status === 'archived' ? 'This group is archived. Restore it first.' : 'This group has no members. Add members first.'}
        </p>
      </div>
    );
  }

  // After Confirm: the result.
  if (result) {
    return (
      <div className="space-y-6">
        <title>{`Courses assigned to ${group.name} | SkillForge`}</title>
        {header}
        <Panel title={`Assigned (${result.assigned.length})`} padded={false}>
          {result.assigned.length === 0 ? (
            <p className="p-4 text-sm text-zinc-600">Nothing new was assigned.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {result.assigned.map((item) => (
                <li key={`${item.trainee.id}-${item.course.id}`} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <Check className="size-4 text-emerald-700" aria-hidden="true" />
                  <span className="font-medium">{item.trainee.name}</span>
                  <span className="text-zinc-600">— {item.course.title}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title={`Skipped (${result.skipped.length})`} padded={false}>
          {result.skipped.length === 0 ? (
            <p className="p-4 text-sm text-zinc-600">No one was skipped.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {result.skipped.map((item, index) => (
                <li key={`${item.trainee.id}-${item.course?.id ?? 'all'}-${index}`} className="px-4 py-2.5 text-sm">
                  <span className="font-medium">{item.trainee.name}</span>
                  {item.course && <span className="text-zinc-600"> — {item.course.title}</span>}
                  <span className="block text-zinc-600">{item.reason}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <div className="flex flex-wrap gap-2">
          <Link to={wsPath.group(group.id)} className={staffButtonClasses()}>Back to the group</Link>
          <Link to={`${wsPath.assignments}?groupId=${group.id}`} className={staffButtonClasses({ variant: 'secondary' })}>See the assignments</Link>
        </div>
      </div>
    );
  }

  const values = getValues();
  return (
    <div className="space-y-6">
      <title>{`Assign courses to ${group.name} | SkillForge`}</title>
      {header}
      {/* The step indicator: the open step has aria-current="step". */}
      <nav aria-label="Steps">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map((item) => (
            <li
              key={item.id}
              aria-current={item.id === step ? 'step' : undefined}
              className={cn(
                'rounded-md border px-3 py-2 text-sm',
                item.id === step ? 'border-emerald-700 bg-emerald-50 font-medium text-emerald-900' : item.id < step ? 'border-zinc-200 bg-white text-zinc-700' : 'border-zinc-200 bg-zinc-50 text-zinc-500',
              )}
            >
              <span className="block text-xs">Step {item.id}</span>
              {item.label}
            </li>
          ))}
        </ol>
      </nav>
      <form noValidate onSubmit={handleSubmit((form) => assign.mutate(form))} className="space-y-6">
        <FormError message={errors.root?.server?.message} />
        {step === 1 && (
          <Panel title="Choose courses" description={`Published courses. ${chosenIds.length} chosen.`}>
            <div className="space-y-3">
              <SearchField label="Search courses" placeholder="Search by title or category" defaultValue={search} onChange={setSearch} />
              {catalogue.data.items.length === 0 && <p className="text-sm text-zinc-600">There are no published courses yet.</p>}
              <ul className="max-h-[28rem] space-y-2 overflow-y-auto rounded-md border border-zinc-200 p-3">
                {visibleCourses.map((course) => (
                  <li key={course.id}>
                    <CheckboxField
                      label={course.title}
                      hint={[course.categoryLabel, `${course.durationMinutes} min`, course.trainer?.name].filter(Boolean).join(' · ')}
                      checked={chosenIds.includes(course.id)}
                      onChange={(event) => toggleCourse(course.id, event.target.checked)}
                    />
                  </li>
                ))}
                {visibleCourses.length === 0 && catalogue.data.items.length > 0 && <li className="text-sm text-zinc-600">No course matches the search.</li>}
              </ul>
              {errors.courses?.message && <p className="text-sm text-red-700">{errors.courses.message}</p>}
              {errors.courses?.root?.message && <p className="text-sm text-red-700">{errors.courses.root.message}</p>}
            </div>
          </Panel>
        )}
        {step === 2 && (
          <Panel title="Order and dates" description="The members do the courses from top to bottom. Dates are optional.">
            <ol className="space-y-4">
              {fields.map((field, index) => (
                <li key={field.id} className="rounded-md border border-zinc-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-zinc-900">
                      {index + 1}. {titles.get(field.courseId) ?? field.courseId}
                    </p>
                    <div className="flex gap-1">
                      <StaffButton variant="ghost" size="sm" aria-label={`Move ${titles.get(field.courseId)} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                        <ArrowUp className="size-4" aria-hidden="true" />
                      </StaffButton>
                      <StaffButton variant="ghost" size="sm" aria-label={`Move ${titles.get(field.courseId)} down`} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>
                        <ArrowDown className="size-4" aria-hidden="true" />
                      </StaffButton>
                      <StaffButton variant="ghost" size="sm" onClick={() => remove(index)}>Remove</StaffButton>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <TextField type="date" label="Start date" error={errors.courses?.[index]?.startDate?.message} {...register(`courses.${index}.startDate`)} />
                    <TextField type="date" label="Deadline" error={errors.courses?.[index]?.dueDate?.message} {...register(`courses.${index}.dueDate`)} />
                  </div>
                  <TextAreaField className="mt-3" label="Instructions" rows={2} hint="Optional. The members see this note on the course." error={errors.courses?.[index]?.instructions?.message} {...register(`courses.${index}.instructions`)} />
                </li>
              ))}
            </ol>
            {fields.length === 0 && <p className="text-sm text-zinc-600">No courses chosen. Go back and choose at least one.</p>}
            {errors.courses?.message && <p className="mt-2 text-sm text-red-700">{errors.courses.message}</p>}
          </Panel>
        )}
        {step === 3 && (
          <Panel title="Priority and members">
            <div className="space-y-5">
              <SelectField label="Priority" options={PRIORITY_OPTIONS} className="max-w-xs" error={errors.priority?.message} {...register('priority')} />
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-zinc-900">
                  Members <span className="font-normal text-zinc-500">({traineeIds.length} of {members.length} chosen)</span>
                </legend>
                <ul className="space-y-2 rounded-md border border-zinc-200 p-3">
                  {members.map((member) => (
                    <li key={member.id}>
                      <CheckboxField
                        label={member.name}
                        hint={member.accountStatus === 'active' ? [member.employeeId, member.jobTitle].filter(Boolean).join(' · ') : 'Deactivated: cannot get courses'}
                        disabled={member.accountStatus !== 'active'}
                        checked={traineeIds.includes(member.id)}
                        onChange={(event) => toggleMember(member.id, event.target.checked)}
                      />
                    </li>
                  ))}
                </ul>
                {errors.traineeIds?.message && <p className="text-sm text-red-700">{errors.traineeIds.message}</p>}
              </fieldset>
            </div>
          </Panel>
        )}
        {step === 4 && (
          <Panel title="Review and confirm" padded={false}>
            <div className="space-y-1 p-4 text-sm text-zinc-700">
              <p>
                <span className="font-medium text-zinc-900">{values.courses.length}</span> course(s) for <span className="font-medium text-zinc-900">{values.traineeIds.length}</span> member(s), priority{' '}
                <Tag>{ASSIGNMENT_PRIORITY_LABELS[priority] ?? priority}</Tag>
              </p>
              <p>Members who already have one of these courses are skipped for that course. Their own path entry stays as it is.</p>
            </div>
            <div className={table.wrap}>
              <table className={cn(table.table, 'min-w-[40rem]')}>
                <caption className="sr-only">Courses to assign</caption>
                <thead>
                  <tr>
                    <th scope="col" className={table.th}>Order</th>
                    <th scope="col" className={table.th}>Course</th>
                    <th scope="col" className={table.th}>Start</th>
                    <th scope="col" className={table.th}>Deadline</th>
                    <th scope="col" className={table.th}>Instructions</th>
                  </tr>
                </thead>
                <tbody>
                  {values.courses.map((item, index) => (
                    <tr key={item.courseId} className={table.row}>
                      <td className={`${table.td} tabular-nums`}>{index + 1}</td>
                      <td className={`${table.td} font-medium`}>{titles.get(item.courseId) ?? item.courseId}</td>
                      <td className={table.td}>{dateText(item.startDate)}</td>
                      <td className={table.td}>{dateText(item.dueDate)}</td>
                      <td className={`${table.td} max-w-xs truncate`}>{item.instructions || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
        {/* The wizard buttons. Back keeps everything chosen. */}
        <div className="flex flex-wrap justify-between gap-2">
          {step > 1 ? <StaffButton variant="secondary" onClick={() => setStep(step - 1)}>Back</StaffButton> : <Link to={wsPath.group(group.id)} className={staffButtonClasses({ variant: 'secondary' })}>Cancel</Link>}
          {step < 4 ? (
            <StaffButton onClick={next}>Next</StaffButton>
          ) : (
            <StaffButton type="submit" loading={assign.isPending}>Confirm and assign</StaffButton>
          )}
        </div>
      </form>
    </div>
  );
}
