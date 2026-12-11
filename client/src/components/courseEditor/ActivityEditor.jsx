// useState keeps the delete dialog open or closed.
import { useState } from 'react';
// The icons.
import { ArrowDown, ArrowUp, Info, Trash2 } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, Panel, SelectField, StaffButton, Tag } from '@/components/staff';
// The form and its values, the materials and the mutation hook.
import ActivityForm from '@/components/courseEditor/ActivityForm';
import MaterialsEditor from '@/components/courseEditor/MaterialsEditor';
import { toActivityFormValues } from '@/components/courseEditor/activityFormValues';
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The activity words and the assessment kinds.
import { ACTIVITY_TYPE_LABELS, ASSESSMENT_TYPES } from '@/constants/learning';
// The builder service.
import { deleteActivity, moveActivity, moveActivityToModule, updateActivity } from '@/services/courseBuilderService';

/**
 * One lesson or assessment in the editor: where it is (order and module), its form, its materials, and delete.
 * Trainees who completed it keep their results: the service refuses to delete it (409 ACTIVITY_IN_USE),
 * and a changed assessment keeps the old hand-ins with a copy of the task they answered.
 */
export default function ActivityEditor({ courseId, data, activity, onSelect, onDirtyChange }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Where the item is: its module, and its place in the whole course.
  const module = data.modules.find((candidate) => candidate.id === activity.moduleId);
  const all = data.modules.flatMap((candidate) => candidate.activities);
  const position = all.findIndex((candidate) => candidate.id === activity.id);
  const isAssessment = ASSESSMENT_TYPES.includes(activity.type);
  const { completedCount, submissionCount } = activity.usage;
  // A final quiz or final assignment has a fixed place: no moving.
  const isFinal = Boolean(module?.isFinal);
  // The modules an item can move to (never the final module).
  const targets = data.modules.filter((candidate) => !candidate.isFinal);
  // The place of the last item before the final module: nothing moves down past it.
  const lastMovable = targets.flatMap((candidate) => candidate.activities).length - 1;

  const save = useBuilderMutation(courseId, (values) => updateActivity(courseId, activity.id, values), { success: 'Saved to the draft.', toastErrors: false });
  const move = useBuilderMutation(courseId, (direction) => moveActivity(courseId, activity.id, direction));
  const moveTo = useBuilderMutation(courseId, (moduleId) => moveActivityToModule(courseId, activity.id, moduleId), { success: 'Moved to the other module.' });
  const remove = useBuilderMutation(courseId, () => deleteActivity(courseId, activity.id), {
    success: 'Deleted from the draft.',
    toastErrors: false,
    onSuccess: () => onSelect(`module:${activity.moduleId}`, { force: true }),
  });

  return (
    <div className="space-y-5">
      <Panel
        title={activity.title}
        description={`${ACTIVITY_TYPE_LABELS[activity.type]} · ${module?.title ?? ''}`}
        actions={
          <>
            {!isFinal && (
              <>
                <StaffButton variant="ghost" size="icon" aria-label="Move up" disabled={position === 0 || move.isPending} onClick={() => move.mutate('up')}>
                  <ArrowUp className="size-4" aria-hidden="true" />
                </StaffButton>
                <StaffButton variant="ghost" size="icon" aria-label="Move down" disabled={position >= lastMovable || move.isPending} onClick={() => move.mutate('down')}>
                  <ArrowDown className="size-4" aria-hidden="true" />
                </StaffButton>
              </>
            )}
            <StaffButton variant="danger" size="sm" leftIcon={Trash2} onClick={() => setConfirmDelete(true)}>Delete</StaffButton>
          </>
        }
      >
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Tag tone={isAssessment ? 'blue' : 'neutral'}>{isAssessment ? 'Assessment' : 'Lesson'}</Tag>
            {isFinal && <Tag tone="blue">Final assessment</Tag>}
            {!activity.isLive && <Tag tone="amber">New in this draft</Tag>}
          </div>
          {!isFinal && targets.length > 1 && (
            <SelectField
              label="Module"
              className="sm:w-72"
              value={activity.moduleId}
              disabled={moveTo.isPending}
              options={targets.map((candidate, index) => ({ value: candidate.id, label: `${index + 1}. ${candidate.title}` }))}
              onChange={(event) => moveTo.mutate(event.target.value)}
            />
          )}
        </div>

        {/* Trainees already used this item: say what a change means for them. */}
        {(completedCount > 0 || submissionCount > 0) && (
          <p className="mb-5 flex gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              {completedCount > 0 && `${completedCount} ${completedCount === 1 ? 'trainee has' : 'trainees have'} completed this. `}
              {submissionCount > 0 && `${submissionCount} hand-in${submissionCount === 1 ? ' is' : 's are'} stored with the version the trainee answered. `}
              Their results stay when you publish changes. New attempts use the new version.
            </span>
          </p>
        )}

        <ActivityForm key={activity.id} defaultValues={toActivityFormValues(activity)} initialVideoFile={activity.videoFile} onSubmit={(values) => save.mutateAsync(values)} onDirtyChange={onDirtyChange} />
      </Panel>

      <Panel>
        <MaterialsEditor courseId={courseId} activity={activity} />
      </Panel>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${activity.title}”?`}
        confirmLabel="Delete"
        danger
        busy={remove.isPending}
        error={remove.error?.message}
        confirmDisabled={completedCount > 0}
        onClose={() => {
          setConfirmDelete(false);
          remove.reset();
        }}
        onConfirm={() => remove.mutate()}
      >
        <p>It is removed from the draft with its {activity.materials.length} {activity.materials.length === 1 ? 'material' : 'materials'}. Trainees keep it until you publish.</p>
        {completedCount > 0 ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
            {completedCount} {completedCount === 1 ? 'trainee has' : 'trainees have'} completed this, so it cannot be deleted. This keeps their results and history. Edit it instead.
          </p>
        ) : (
          submissionCount > 0 && <p>The {submissionCount} hand-ins and their reviews are kept.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
