// useCallback keeps the blocker test stable; useEffect fills the form and warns on reload; useMemo builds lookups; useState keeps the pickers and dialogs.
import { useCallback, useEffect, useMemo, useState } from 'react';
// Link opens the trainee; useBlocker stops leaving with unsaved edits; useParams reads the trainee id.
import { Link, useBlocker, useParams } from 'react-router';
// useQuery loads the path, the courses and the templates; useMutation saves; useQueryClient refreshes.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state, the entry list and the schema bridge.
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The icons.
import { ArrowDown, ArrowUp, Plus, Send, Trash2, Undo2 } from 'lucide-react';
// The plain kit.
import {
  CheckboxField,
  ConfirmDialog,
  ErrorMessage,
  FormError,
  LoadingState,
  PageHeader,
  Panel,
  SelectField,
  StaffButton,
  Tag,
  TextAreaField,
  TextField,
  staffToast,
} from '@/components/staff';
// The priorities.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too, and the unlock modes.
import { UNLOCK_MODES, pathSchema } from '@/schemas/pathSchemas';
// The path service and the published course list.
import { discardPathDraft, getTraineePath, listPathTemplates, publishPath, savePathDraft } from '@/services/trainingPathService';
import { listCatalogue } from '@/services/workspaceService';

// The options of the priority select.
const PRIORITY_OPTIONS = ASSIGNMENT_PRIORITIES.map((item) => ({ value: item.id, label: item.label }));
// The options of the unlock select: when a course opens for the trainee.
const UNLOCK_OPTIONS = [
  { value: UNLOCK_MODES.PREVIOUS, label: 'After the course above is completed' },
  { value: UNLOCK_MODES.ALWAYS, label: 'Open at once' },
  { value: UNLOCK_MODES.CUSTOM, label: 'After chosen courses are completed' },
];
// The words and tones of the live states.
const STATE_LOOK = {
  completed: { label: 'Completed', tone: 'blue' },
  current: { label: 'Current', tone: 'green' },
  open: { label: 'Open', tone: 'neutral' },
  locked: { label: 'Locked', tone: 'amber' },
};

/** The form values of a path view: the draft when there is one, else the published path. */
function toFormValues(view) {
  const source = view.draft ?? { ...view.path, entries: view.entries };
  return {
    name: source.name ?? '',
    description: source.description ?? '',
    goals: source.goals ?? '',
    entries: source.entries.map((entry) => ({
      id: entry.id,
      courseId: entry.courseId,
      priority: entry.priority ?? 'normal',
      startDate: entry.startDate ?? '',
      dueDate: entry.dueDate ?? '',
      instructions: entry.instructions ?? '',
      unlock: entry.unlock ?? UNLOCK_MODES.PREVIOUS,
      prerequisiteCourseIds: entry.prerequisiteCourseIds ?? [],
    })),
  };
}

/**
 * The learning path editor of one trainee (/workspace/trainees/:userId/path).
 * The courses in order (top to bottom), each with priority, dates, a note and when it opens.
 * Save draft keeps the changes away from the trainee; Publish makes them the trainee's path
 * (new courses are assigned, never-started removed courses are unassigned, dates are updated).
 * The live path (what the trainee sees now) shows next to the editor.
 */
export default function PathEditorPage() {
  const { userId } = useParams();
  const queryClient = useQueryClient();
  // The course chosen in the "Add course" select, and the template chosen in "Apply template".
  const [courseToAdd, setCourseToAdd] = useState('');
  const [templateToApply, setTemplateToApply] = useState('');
  // A short message after "Apply template" (how many courses were added or skipped).
  const [templateNote, setTemplateNote] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const query = useQuery({ queryKey: wsKeys.traineePath(userId), queryFn: () => getTraineePath(userId) });
  const canEdit = Boolean(query.data?.permissions.canEdit);
  const catalogue = useQuery({ queryKey: wsKeys.catalogue({}), queryFn: () => listCatalogue({}), enabled: canEdit });
  const templates = useQuery({ queryKey: wsKeys.templates, queryFn: listPathTemplates, enabled: canEdit });
  const { register, handleSubmit, control, setValue, setError, reset, getValues, formState } = useForm({
    resolver: zodResolver(pathSchema),
    mode: 'onTouched',
    defaultValues: { name: '', description: '', goals: '', entries: [] },
  });
  const { errors, isDirty, dirtyFields } = formState;
  const { fields, append, remove, move } = useFieldArray({ control, name: 'entries' });
  const entries = useWatch({ control, name: 'entries' }) ?? [];

  // Fill the form with the path each time the service sends a new version (load, save, publish, discard).
  useEffect(() => {
    if (query.data) reset(toFormValues(query.data));
  }, [query.data, reset]);

  // Leaving the page with unsaved edits asks first. The test compares the address only.
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }) => isDirty && currentLocation.pathname !== nextLocation.pathname, [isDirty]));
  // Closing the tab or reloading with unsaved edits: the browser asks.
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  // What the service knows about each course of the path (title, started, group), by course id.
  const known = useMemo(() => {
    const map = new Map();
    for (const entry of [...(query.data?.entries ?? []), ...(query.data?.draft?.entries ?? [])]) map.set(entry.courseId, entry);
    return map;
  }, [query.data]);
  // The titles of every published course, for new entries.
  const catalogueTitles = useMemo(() => new Map((catalogue.data?.items ?? []).map((course) => [course.id, course.title])), [catalogue.data]);
  /** The title of a course of the path. */
  const titleOf = (courseId) => known.get(courseId)?.course.title ?? catalogueTitles.get(courseId) ?? 'Course';
  // The published courses that are not in the path yet.
  const addable = (catalogue.data?.items ?? []).filter((course) => !entries.some((entry) => entry.courseId === course.id));

  /** Put the service's answer in the cache and refresh the other workspace lists. */
  function applyView(view, message) {
    queryClient.setQueryData(wsKeys.traineePath(userId), view);
    queryClient.invalidateQueries({ queryKey: wsKeys.all });
    if (message) staffToast.success(message);
  }

  /** A service error: a field ("entries.2.courseId") goes to the form; the rest to the top. */
  function showError(error) {
    if (error.field) setError(error.field, { type: 'server', message: error.message });
    setError('root.server', { type: 'server', message: error.message });
  }

  const save = useMutation({
    mutationFn: (values) => savePathDraft(userId, values),
    onSuccess: (view) => applyView(view, 'Draft saved. The trainee does not see it until you publish.'),
    onError: showError,
  });
  const publish = useMutation({
    // Unsaved edits are saved to the draft first, then the draft is published.
    mutationFn: async (values) => {
      if (values) await savePathDraft(userId, values);
      return publishPath(userId);
    },
    onSuccess: (view) => {
      setPublishing(false);
      applyView(view, 'Path published. The trainee sees the new path now.');
    },
    onError: (error) => {
      setPublishing(false);
      showError(error);
    },
  });
  const discard = useMutation({
    mutationFn: () => discardPathDraft(userId),
    onSuccess: (view) => {
      setDiscarding(false);
      applyView(view, 'Draft discarded.');
    },
  });

  /** Add the chosen course at the end of the path. */
  function addCourse() {
    if (!courseToAdd) return;
    append({ id: '', courseId: courseToAdd, priority: 'normal', startDate: '', dueDate: '', instructions: '', unlock: UNLOCK_MODES.PREVIOUS, prerequisiteCourseIds: [] });
    setCourseToAdd('');
  }

  /** Add the template's published courses that are not in the path yet, in the template's order. */
  function applyTemplate() {
    const template = templates.data?.items.find((item) => item.id === templateToApply);
    if (!template) return;
    const present = new Set(getValues('entries').map((entry) => entry.courseId));
    const fresh = template.courses.filter((course) => !present.has(course.id));
    for (const course of fresh) append({ id: '', courseId: course.id, priority: 'normal', startDate: '', dueDate: '', instructions: '', unlock: UNLOCK_MODES.PREVIOUS, prerequisiteCourseIds: [] });
    setTemplateNote(`${template.name}: ${fresh.length} course(s) added, ${template.courses.length - fresh.length} already in the path.${template.plannedTitles?.length ? ` ${template.plannedTitles.length} planned course(s) of the track are not built yet.` : ''}`);
    setTemplateToApply('');
  }

  /** Remove an entry; prerequisites that named its course are dropped from the others. */
  function removeEntry(index) {
    const courseId = getValues(`entries.${index}.courseId`);
    remove(index);
    getValues('entries').forEach((entry, position) => {
      if (entry.prerequisiteCourseIds.includes(courseId)) {
        setValue(`entries.${position}.prerequisiteCourseIds`, entry.prerequisiteCourseIds.filter((id) => id !== courseId), { shouldDirty: true });
      }
    });
  }

  /** Tick or untick a prerequisite of one entry. */
  function togglePrerequisite(index, courseId, checked) {
    const current = getValues(`entries.${index}.prerequisiteCourseIds`);
    const next = checked ? [...new Set([...current, courseId])] : current.filter((id) => id !== courseId);
    setValue(`entries.${index}.prerequisiteCourseIds`, next, { shouldDirty: true, shouldValidate: true });
  }

  if (query.isPending) return <LoadingState label="Loading the learning path…" />;
  if (query.isError) return <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="This learning path could not be loaded." />;

  const { trainee, path, draft, state } = query.data;
  // Publish needs a saved draft or unsaved edits.
  const canPublish = canEdit && (Boolean(draft) || isDirty);
  return (
    <div className="space-y-6">
      <title>{`Learning path of ${trainee.name} | SkillForge`}</title>
      <PageHeader
        title={`Learning path of ${trainee.name}`}
        description="The trainee follows the courses from top to bottom. Changes stay in a draft until you publish them."
        back={{ to: wsPath.trainee(trainee.id), label: trainee.name }}
        meta={
          <>
            {draft ? <Tag tone="amber">Unpublished draft · saved {formatRelative(draft.updatedAt)}</Tag> : <Tag tone="green">Published</Tag>}
            {isDirty && <Tag tone="amber">Unsaved edits</Tag>}
            {path.publishedAt && <span className="text-sm text-zinc-600">Last published {formatDate(path.publishedAt)}</span>}
          </>
        }
        actions={
          canEdit && (
            <>
              {draft && <StaffButton variant="secondary" leftIcon={Undo2} onClick={() => setDiscarding(true)}>Discard draft</StaffButton>}
              <StaffButton variant="secondary" type="submit" form="path-form" loading={save.isPending} disabled={!isDirty}>Save draft</StaffButton>
              <StaffButton leftIcon={Send} disabled={!canPublish} onClick={() => setPublishing(true)}>Publish</StaffButton>
            </>
          )
        }
      />
      {!canEdit && <p className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-700">You can see this path, but you cannot change it.</p>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form id="path-form" noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="min-w-0 space-y-6">
          <FormError message={errors.root?.server?.message} />
          {/* fieldset disabled: a read-only view when the viewer cannot edit. */}
          <fieldset disabled={!canEdit} className="min-w-0 space-y-6">
            <Panel title="About the path">
              <div className="space-y-4">
                <TextField label="Path name" required error={errors.name?.message} {...register('name')} />
                <TextAreaField label="Description" rows={2} error={errors.description?.message} {...register('description')} />
                <TextAreaField label="Goals" rows={3} hint="One goal per line. The trainee sees them above the path." error={errors.goals?.message} {...register('goals')} />
              </div>
            </Panel>
            <Panel title={`Courses (${fields.length})`} description="Top to bottom: the order the trainee follows.">
              {fields.length === 0 && <p className="text-sm text-zinc-600">The path has no courses yet. Add a course or apply a template below.</p>}
              {errors.entries?.message && <p className="mb-3 text-sm text-red-700">{errors.entries.message}</p>}
              <ol className="space-y-4">
                {fields.map((field, index) => {
                  const entry = entries[index] ?? field;
                  const info = known.get(entry.courseId);
                  const title = titleOf(entry.courseId);
                  const entryErrors = errors.entries?.[index];
                  // A group entry changed here becomes "customized" when the draft is saved.
                  const changedNow = Boolean(dirtyFields.entries?.[index] && Object.keys(dirtyFields.entries[index]).length > 0);
                  // A course the trainee started stays (their progress is kept). A new entry can always go.
                  const removable = !info || info.canRemove;
                  const others = entries.filter((other) => other.courseId !== entry.courseId);
                  return (
                    <li key={field.id} className="rounded-md border border-zinc-200 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium break-words text-zinc-900">
                            {index + 1}. {title}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {info?.groupName ? <Tag tone="blue">Group: {info.groupName}</Tag> : <Tag>Individual</Tag>}
                            {info?.groupName && (info.customized || changedNow) && <Tag tone="amber">{info.customized ? 'Customized' : 'Will be customized'}</Tag>}
                            {!info && <Tag tone="green">New</Tag>}
                            {info?.enrollment && <Tag>{info.enrollment.progressPercent}% done</Tag>}
                          </div>
                          {entryErrors?.courseId?.message && <p className="mt-1 text-sm text-red-700">{entryErrors.courseId.message}</p>}
                        </div>
                        <div className="flex gap-1">
                          <StaffButton variant="ghost" size="sm" aria-label={`Move ${title} up`} disabled={index === 0} onClick={() => move(index, index - 1)}>
                            <ArrowUp className="size-4" aria-hidden="true" />
                          </StaffButton>
                          <StaffButton variant="ghost" size="sm" aria-label={`Move ${title} down`} disabled={index === fields.length - 1} onClick={() => move(index, index + 1)}>
                            <ArrowDown className="size-4" aria-hidden="true" />
                          </StaffButton>
                          {removable && (
                            <StaffButton variant="ghost" size="sm" aria-label={`Remove ${title}`} onClick={() => removeEntry(index)}>
                              <Trash2 className="size-4" aria-hidden="true" />
                            </StaffButton>
                          )}
                        </div>
                      </div>
                      {!removable && <p className="mt-1 text-xs text-zinc-500">{trainee.name} has started this course, so it stays in the path. Their progress is kept.</p>}
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <SelectField label="Priority" options={PRIORITY_OPTIONS} error={entryErrors?.priority?.message} {...register(`entries.${index}.priority`)} />
                        <TextField type="date" label="Start date" error={entryErrors?.startDate?.message} {...register(`entries.${index}.startDate`)} />
                        <TextField type="date" label="Deadline" error={entryErrors?.dueDate?.message} {...register(`entries.${index}.dueDate`)} />
                      </div>
                      <SelectField className="mt-3" label="Opens" options={UNLOCK_OPTIONS} error={entryErrors?.unlock?.message} {...register(`entries.${index}.unlock`)} />
                      {entry.unlock === UNLOCK_MODES.CUSTOM && (
                        <fieldset className="mt-3 space-y-2 rounded-md border border-zinc-200 p-3">
                          <legend className="px-1 text-sm font-medium text-zinc-900">Complete these first</legend>
                          {others.length === 0 && <p className="text-sm text-zinc-600">Add another course to the path first.</p>}
                          {others.map((other) => (
                            <CheckboxField
                              key={other.courseId}
                              label={titleOf(other.courseId)}
                              checked={entry.prerequisiteCourseIds.includes(other.courseId)}
                              onChange={(event) => togglePrerequisite(index, other.courseId, event.target.checked)}
                            />
                          ))}
                          {entryErrors?.prerequisiteCourseIds?.message && <p className="text-sm text-red-700">{entryErrors.prerequisiteCourseIds.message}</p>}
                        </fieldset>
                      )}
                      <TextAreaField className="mt-3" label="Instructions" rows={2} hint="Optional. The trainee sees this note on the course." error={entryErrors?.instructions?.message} {...register(`entries.${index}.instructions`)} />
                    </li>
                  );
                })}
              </ol>
            </Panel>
            {canEdit && (
              <Panel title="Add courses">
                <div className="space-y-5">
                  {catalogue.isError && <ErrorMessage error={catalogue.error} onRetry={() => catalogue.refetch()} title="The courses could not be loaded." />}
                  <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <SelectField
                      label="Add a published course"
                      placeholder={catalogue.isPending ? 'Loading courses…' : addable.length === 0 ? 'Every published course is in the path' : 'Choose a course'}
                      options={addable.map((course) => ({ value: course.id, label: course.title }))}
                      value={courseToAdd}
                      onChange={(event) => setCourseToAdd(event.target.value)}
                    />
                    <StaffButton variant="secondary" leftIcon={Plus} disabled={!courseToAdd} onClick={addCourse}>Add course</StaffButton>
                  </div>
                  <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <SelectField
                      label="Apply a template"
                      placeholder={templates.isPending ? 'Loading templates…' : 'Choose a template'}
                      options={(templates.data?.items ?? []).map((template) => ({ value: template.id, label: `${template.name} (${template.courses.length} courses)` }))}
                      value={templateToApply}
                      onChange={(event) => setTemplateToApply(event.target.value)}
                    />
                    <StaffButton variant="secondary" disabled={!templateToApply} onClick={applyTemplate}>Apply template</StaffButton>
                  </div>
                  {/* The hint sits under the row, so the button lines up with the select. */}
                  <p className="-mt-3 text-xs text-zinc-500">A template adds its published courses that are not in the path yet, at the end.</p>
                  {templateNote && <p role="status" className="text-sm text-zinc-700">{templateNote}</p>}
                </div>
              </Panel>
            )}
          </fieldset>
        </form>
        {/* The path as the trainee sees it now (the published version). */}
        <Panel title="Live path" description="What the trainee sees now, top to bottom." className="h-fit">
          {state.items.length === 0 ? (
            <p className="text-sm text-zinc-600">No assigned courses yet.</p>
          ) : (
            <ol className="space-y-3">
              {state.items.map((item) => (
                <li key={item.entryId} className="border-b border-zinc-100 pb-3 last:border-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="min-w-0 text-sm font-medium break-words text-zinc-900">
                      {item.position}. {item.course.title}
                    </p>
                    <Tag tone={STATE_LOOK[item.state].tone}>{STATE_LOOK[item.state].label}</Tag>
                  </div>
                  {item.state === 'locked' && <p className="text-xs text-zinc-600">After {item.lockedBy.map((course) => course.title).join(' and ')}</p>}
                  {item.groupName && <p className="text-xs text-zinc-500">Group: {item.groupName}</p>}
                  {item.enrollment.dueDate && <p className="text-xs text-zinc-500">Due {formatDate(item.enrollment.dueDate)}</p>}
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-sm text-zinc-600">
            {state.completedCount} of {state.total} completed.{' '}
            <Link to={wsPath.trainee(trainee.id, 'path')} className="font-medium text-emerald-800 hover:underline">Open the profile</Link>
          </p>
        </Panel>
      </div>
      <ConfirmDialog
        open={publishing}
        title="Publish this path?"
        confirmLabel="Publish path"
        busy={publish.isPending}
        onConfirm={() => publish.mutate(isDirty ? getValues() : null)}
        onClose={() => setPublishing(false)}
      >
        <ul className="list-disc space-y-1 pl-5">
          {isDirty && <li>Your unsaved edits are saved to the draft first.</li>}
          <li>New courses are assigned to {trainee.name} with these dates, priorities and notes.</li>
          <li>Removed courses that {trainee.name} never started are unassigned.</li>
          <li>Dates, priorities and notes of open courses are updated. Completed courses do not change.</li>
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={discarding}
        title="Discard the draft?"
        confirmLabel="Discard draft"
        danger
        busy={discard.isPending}
        error={discard.error?.message}
        onConfirm={() => discard.mutate()}
        onClose={() => {
          setDiscarding(false);
          discard.reset();
        }}
      >
        <p>The saved draft is deleted. The published path stays as it is.</p>
      </ConfirmDialog>
      <ConfirmDialog open={blocker.state === 'blocked'} title="Leave without saving?" confirmLabel="Leave without saving" cancelLabel="Stay" danger onClose={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()}>
        <p>The path has edits that are not saved to the draft. They are lost if you leave.</p>
      </ConfirmDialog>
    </div>
  );
}
