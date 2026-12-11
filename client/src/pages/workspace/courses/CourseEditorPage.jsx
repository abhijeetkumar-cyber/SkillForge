// useCallback keeps the dirty reporter stable; useEffect warns before a reload; useRef and useState keep the editor state.
import { useCallback, useEffect, useRef, useState } from 'react';
// Link goes to the preview; useBlocker stops leaving with unsaved edits; useParams and useSearchParams read the address.
import { Link, useBlocker, useLocation, useParams, useSearchParams } from 'react-router';
// useQuery loads the course; useQueryClient refreshes every course page after publishing.
import { useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { Eye, Info, Save, Send, Undo2 } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, ErrorMessage, LoadingState, PageHeader, Panel, StaffButton, staffButtonClasses } from '@/components/staff';
// The status label.
import CourseStatusTag from '@/components/trainer/CourseStatusTag';
// The editor parts.
import ActivityEditor from '@/components/courseEditor/ActivityEditor';
import AllAssessmentsView from '@/components/courseEditor/AllAssessmentsView';
import AllMaterialsView from '@/components/courseEditor/AllMaterialsView';
import CourseDetailsForm from '@/components/courseEditor/CourseDetailsForm';
import CourseOutline from '@/components/courseEditor/CourseOutline';
import ModuleEditor from '@/components/courseEditor/ModuleEditor';
import ModuleForm from '@/components/courseEditor/ModuleForm';
import NewActivityEditor from '@/components/courseEditor/NewActivityEditor';
import PublishDialog from '@/components/courseEditor/PublishDialog';
import ThumbnailEditor from '@/components/courseEditor/ThumbnailEditor';
import { toCourseFormValues } from '@/components/courseEditor/courseFormValues';
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The course statuses.
import { COURSE_STATUS } from '@/constants/courses';
// Dates in words.
import { formatRelative } from '@/lib/dates';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
// The builder service.
import { addModule, discardDraft, getCourseForEdit, publishCourse, updateCourse } from '@/services/courseBuilderService';

// The id of the open form, for the "Save draft" button in the header.
const FORM_ID = 'course-editor-form';

/** The right panel for the open section, like "module:chp_1". */
function EditorSection({ courseId, data, selection, onSelect, onDirtyChange }) {
  const save = useBuilderMutation(courseId, (values) => updateCourse(courseId, values), { success: 'Course information saved to the draft.', toastErrors: false });
  const add = useBuilderMutation(courseId, (values) => addModule(courseId, values), {
    success: 'Module added to the draft.',
    toastErrors: false,
    // The new module is the last one before the final assessment.
    onSuccess: (result) => onSelect(`module:${result.modules.filter((module) => !module.isFinal).at(-1).id}`, { force: true }),
  });
  const [kind, id] = selection.split(/:(.*)/s);
  const activities = data.modules.flatMap((module) => module.activities);

  if (selection === 'details') {
    return (
      <Panel title="Course information" description="What trainees see on the course page.">
        <div className="space-y-6">
          <ThumbnailEditor courseId={courseId} thumbnail={data.course.thumbnail} />
          <CourseDetailsForm
            key={data.course.id}
            formId={FORM_ID}
            defaultValues={toCourseFormValues(data.course)}
            submitLabel="Save changes"
            onDirtyChange={onDirtyChange}
            // The saved values come back from the service (tags tidied, empty lines dropped).
            onSubmit={async (values) => toCourseFormValues((await save.mutateAsync(values)).course)}
          />
        </div>
      </Panel>
    );
  }
  if (selection === 'materials') return <AllMaterialsView data={data} onSelect={onSelect} />;
  if (selection === 'assessments') return <AllAssessmentsView data={data} onSelect={onSelect} />;
  if (selection === 'new-module') {
    return (
      <Panel title="Add module" description="A module groups lessons and assessments, like a chapter.">
        <ModuleForm formId={FORM_ID} submitLabel="Add module" onSubmit={(values) => add.mutateAsync(values)} onCancel={() => onSelect('details')} onDirtyChange={onDirtyChange} />
      </Panel>
    );
  }
  const module = data.modules.find((candidate) => candidate.id === id);
  if (kind === 'module' && module) return <ModuleEditor key={module.id} courseId={courseId} data={data} module={module} onSelect={onSelect} onDirtyChange={onDirtyChange} />;
  // "Add final quiz" and "Add final assignment": the final module with the type already chosen.
  const finalModule = data.modules.find((candidate) => candidate.isFinal);
  if (kind === 'new-final' && finalModule && !finalModule.activities.some((activity) => activity.type === id)) {
    return <NewActivityEditor key={`final-${id}`} courseId={courseId} module={finalModule} fixedType={id} onSelect={onSelect} onDirtyChange={onDirtyChange} />;
  }
  if (kind === 'new-activity' && module) return <NewActivityEditor key={module.id} courseId={courseId} module={module} onSelect={onSelect} onDirtyChange={onDirtyChange} />;
  const activity = activities.find((candidate) => candidate.id === id);
  if (kind === 'activity' && activity) return <ActivityEditor key={activity.id} courseId={courseId} data={data} activity={activity} onSelect={onSelect} onDirtyChange={onDirtyChange} />;
  // The item was deleted (or the address is old).
  return (
    <Panel title="Not found">
      <p className="text-sm text-zinc-700">This item is not in the course any more.</p>
      <StaffButton className="mt-4" variant="secondary" onClick={() => onSelect('details', { force: true })}>Open course information</StaffButton>
    </Panel>
  );
}

/**
 * The course editor (/workspace/courses/:courseId/edit): the outline on the left, the editor of the open item
 * on the right. Every save goes to the course's draft; trainees see the published version until
 * "Publish updates". The open item is in the address (?section=...), so a reload keeps it.
 */
export default function CourseEditorPage() {
  const { courseId } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const selection = params.get('section') ?? 'details';
  const query = useQuery({ queryKey: queryKeys.managedCourse(courseId, 'draft'), queryFn: () => getCourseForEdit(courseId) });
  const data = query.data;

  // Unsaved edits in the open form. The ref is for the blocker (it must see the newest value at once).
  const [isDirty, setIsDirty] = useState(false);
  const dirtyRef = useRef(false);
  // true for one move that must not ask (after a save that opens the new item).
  const skipRef = useRef(false);
  const onDirtyChange = useCallback((dirty) => {
    dirtyRef.current = dirty;
    setIsDirty(dirty);
  }, []);

  // Ask before leaving the page or the item with unsaved edits (links, the back button, the outline).
  const blocker = useBlocker(useCallback(({ currentLocation, nextLocation }) => {
    if (skipRef.current || !dirtyRef.current) return false;
    return currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search;
  }, []));
  // A move happened: the next one asks again.
  useEffect(() => {
    skipRef.current = false;
  }, [location]);
  // Closing the tab or reloading with unsaved edits: the browser asks.
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  /** Open a section. force: after a save, open it without asking. */
  const select = useCallback((next, { force = false } = {}) => {
    if (force) skipRef.current = true;
    setParams(next === 'details' ? {} : { section: next });
  }, [setParams]);

  // Publish and discard.
  const [dialog, setDialog] = useState(null);
  const publish = useBuilderMutation(courseId, () => publishCourse(courseId), {
    success: 'Published. Trainees see the new version now.',
    toastErrors: false,
    onSuccess: () => {
      setDialog(null);
      // Every learning page reads the new version.
      queryClient.invalidateQueries();
    },
  });
  const discard = useBuilderMutation(courseId, () => discardDraft(courseId), {
    success: 'Unpublished changes discarded.',
    onSuccess: () => {
      setDialog(null);
      select('details', { force: true });
    },
  });

  if (query.isPending) return <LoadingState label="Opening the course…" />;
  if (query.isError) return <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="The course could not be opened." />;

  const { course, draft, permissions } = data;
  const isUnpublished = course.status === COURSE_STATUS.DRAFT;
  return (
    <div className="space-y-5">
      <title>{`Edit ${course.title} | SkillForge`}</title>
      <PageHeader
        title={course.title}
        back={{ to: `/workspace/courses/${courseId}`, label: 'Course page' }}
        meta={
          <>
            <CourseStatusTag status={course.status} hasChanges={draft.exists} />
            <span className="text-xs text-zinc-500" role="status">
              {isDirty ? 'Unsaved edits in the open form' : draft.exists ? `Draft saved ${formatRelative(draft.updatedAt)}` : 'No unpublished changes'}
            </span>
          </>
        }
        actions={
          <>
            <StaffButton type="submit" form={FORM_ID} variant="secondary" leftIcon={Save} disabled={!isDirty}>Save draft</StaffButton>
            <Link to={`/workspace/courses/${courseId}/preview`} className={staffButtonClasses({ variant: 'secondary' })}>
              <Eye className="size-4" aria-hidden="true" />Preview
            </Link>
            {draft.exists && !isUnpublished && (
              <StaffButton variant="ghost" leftIcon={Undo2} onClick={() => setDialog('discard')}>Discard changes</StaffButton>
            )}
            <StaffButton leftIcon={Send} disabled={isDirty || !(draft.exists || isUnpublished)} title={isDirty ? 'Save or cancel the open form first.' : undefined} onClick={() => setDialog('publish')}>
              {isUnpublished ? 'Publish course' : 'Publish updates'}
            </StaffButton>
          </>
        }
      />

      {/* What trainees see while the trainer edits. */}
      <p className="flex gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700">
        <Info className="mt-0.5 size-4 shrink-0 text-zinc-500" aria-hidden="true" />
        {isUnpublished
          ? 'This course is not published. Trainees cannot see it. Publish it when it is ready, then assign it.'
          : draft.exists
            ? `You are editing a draft (${draft.changes.length} ${draft.changes.length === 1 ? 'change' : 'changes'}). ${data.assignments.total} assigned trainees see the published version until you publish.`
            : 'Your edits are saved as a draft. Trainees see them only after you publish.'}
      </p>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="staff-panel p-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <CourseOutline data={data} selection={selection} onSelect={select} />
        </aside>
        <div className="min-w-0">
          {permissions.canEdit ? (
            <EditorSection courseId={courseId} data={data} selection={selection} onSelect={select} onDirtyChange={onDirtyChange} />
          ) : (
            <Panel><p className="text-sm text-zinc-700">You can view this course, but only its trainer can change it.</p></Panel>
          )}
        </div>
      </div>

      <PublishDialog open={dialog === 'publish'} data={data} busy={publish.isPending} error={publish.error?.message} onPublish={() => publish.mutate()} onClose={() => { setDialog(null); publish.reset(); }} />
      <ConfirmDialog
        open={dialog === 'discard'}
        title="Discard unpublished changes?"
        confirmLabel="Discard changes"
        danger
        busy={discard.isPending}
        onClose={() => setDialog(null)}
        onConfirm={() => discard.mutate()}
      >
        <p>The course goes back to the published version. These changes are lost:</p>
        <ul className="list-disc pl-5">
          {draft.changes.slice(0, 8).map((change, index) => <li key={`${index}-${change}`}>{change}</li>)}
          {draft.changes.length > 8 && <li>and {draft.changes.length - 8} more</li>}
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Leave without saving?"
        confirmLabel="Leave without saving"
        cancelLabel="Stay"
        danger
        onClose={() => blocker.reset?.()}
        onConfirm={() => blocker.proceed?.()}
      >
        <p>The open form has edits that are not saved to the draft. They are lost if you leave.</p>
      </ConfirmDialog>
    </div>
  );
}
