// useState keeps the delete dialog open or closed.
import { useState } from 'react';
// The icons.
import { ArrowDown, ArrowUp, Copy, Flag, Plus, Trash2 } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, Panel, StaffButton, Tag } from '@/components/staff';
// The module form and the shared mutation hook.
import ModuleForm from '@/components/courseEditor/ModuleForm';
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The activity icons and words.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
import { ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES } from '@/constants/learning';
// The builder service.
import { deleteModule, duplicateModule, moveModule, updateModule } from '@/services/courseBuilderService';

/**
 * One module in the editor: its title and description, its place in the course, a copy, and delete.
 * Delete removes its lessons from the draft too. The service refuses (409 MODULE_IN_USE) when trainees
 * completed one of them, so no result or history is lost.
 */
export default function ModuleEditor({ courseId, data, module, onSelect, onDirtyChange }) {
  // The final assessment has its own fixed panel.
  if (module.isFinal) return <FinalModulePanel module={module} onSelect={onSelect} />;
  return <NormalModuleEditor courseId={courseId} data={data} module={module} onSelect={onSelect} onDirtyChange={onDirtyChange} />;
}

/**
 * The fixed "Final assessment" section: it cannot move, be copied or be deleted.
 * It holds one final quiz, then one final assignment; both are needed to publish.
 */
function FinalModulePanel({ module, onSelect }) {
  // The final item of each kind, or undefined.
  const itemOf = (type) => module.activities.find((activity) => activity.type === type);
  const slots = [
    { type: ACTIVITY_TYPES.QUIZ, label: 'Final quiz', add: 'Add final quiz' },
    { type: ACTIVITY_TYPES.ASSIGNMENT, label: 'Final assignment', add: 'Add final assignment' },
  ];
  return (
    <Panel title="Final assessment" description="Every course ends here. Trainees take the final quiz, then hand in the final assignment. The course is completed only when both pass.">
      <ol className="divide-y divide-zinc-100 rounded-md border border-zinc-200">
        {slots.map((slot, position) => {
          const item = itemOf(slot.type);
          const Icon = ACTIVITY_ICONS[slot.type];
          return (
            <li key={slot.type} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <span className="w-5 text-xs text-zinc-500 tabular-nums">{position + 1}</span>
              <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium tracking-wide text-zinc-500 uppercase">{slot.label}</span>
                <span className="block truncate font-medium text-zinc-900">{item ? item.title : 'Not added yet'}</span>
              </span>
              {item ? (
                <StaffButton variant="secondary" size="sm" onClick={() => onSelect(`activity:${item.id}`)}>Edit</StaffButton>
              ) : (
                <StaffButton size="sm" leftIcon={Plus} onClick={() => onSelect(`new-final:${slot.type}`)}>{slot.add}</StaffButton>
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
        <Flag className="size-3.5" aria-hidden="true" />
        This section always stays at the end of the course.
      </p>
    </Panel>
  );
}

/** A normal module: its form, its place, a copy and delete. */
function NormalModuleEditor({ courseId, data, module, onSelect, onDirtyChange }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const index = data.modules.findIndex((candidate) => candidate.id === module.id);
  // The numbers the delete dialog explains.
  const completedItems = module.activities.filter((activity) => activity.usage.completedCount > 0);
  const submissions = module.activities.reduce((sum, activity) => sum + activity.usage.submissionCount, 0);

  const save = useBuilderMutation(courseId, (values) => updateModule(courseId, module.id, values), { success: 'Module saved to the draft.', toastErrors: false });
  const move = useBuilderMutation(courseId, (direction) => moveModule(courseId, module.id, direction));
  const copy = useBuilderMutation(courseId, () => duplicateModule(courseId, module.id), {
    success: 'Module copied.',
    // The copy comes right after the original.
    onSuccess: (result) => onSelect(`module:${result.modules[index + 1].id}`, { force: true }),
  });
  const remove = useBuilderMutation(courseId, () => deleteModule(courseId, module.id), {
    success: 'Module deleted from the draft.',
    toastErrors: false,
    onSuccess: () => onSelect('details', { force: true }),
  });

  return (
    <div className="space-y-5">
      <Panel
        title={`Module ${index + 1}`}
        description="The title and description trainees see."
        actions={
          <>
            <StaffButton variant="ghost" size="icon" aria-label="Move module up" disabled={index === 0 || move.isPending} onClick={() => move.mutate('up')}>
              <ArrowUp className="size-4" aria-hidden="true" />
            </StaffButton>
            <StaffButton variant="ghost" size="icon" aria-label="Move module down" disabled={index >= data.modules.filter((candidate) => !candidate.isFinal).length - 1 || move.isPending} onClick={() => move.mutate('down')}>
              <ArrowDown className="size-4" aria-hidden="true" />
            </StaffButton>
            <StaffButton variant="secondary" size="sm" leftIcon={Copy} loading={copy.isPending} onClick={() => copy.mutate()}>Duplicate</StaffButton>
            <StaffButton variant="danger" size="sm" leftIcon={Trash2} onClick={() => setConfirmDelete(true)}>Delete</StaffButton>
          </>
        }
      >
        <ModuleForm key={module.id} defaultValues={{ title: module.title, description: module.description ?? '' }} onSubmit={(values) => save.mutateAsync(values)} onDirtyChange={onDirtyChange} />
      </Panel>

      <Panel
        title={`Lessons and assessments (${module.activities.length})`}
        actions={<StaffButton variant="secondary" size="sm" leftIcon={Plus} onClick={() => onSelect(`new-activity:${module.id}`)}>Add lesson or assessment</StaffButton>}
        padded={false}
      >
        {module.activities.length === 0 ? (
          <p className="px-5 py-6 text-sm text-zinc-600">This module is empty. A module needs at least one item before you publish.</p>
        ) : (
          <ol className="divide-y divide-zinc-100">
            {module.activities.map((activity, position) => {
              const Icon = ACTIVITY_ICONS[activity.type];
              return (
                <li key={activity.id}>
                  <button type="button" onClick={() => onSelect(`activity:${activity.id}`)} className="flex w-full items-center gap-3 px-5 py-3 text-left text-sm hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-700">
                    <span className="w-5 text-xs text-zinc-500 tabular-nums">{position + 1}</span>
                    <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-medium text-zinc-900">{activity.title}</span>
                    <Tag>{ACTIVITY_TYPE_LABELS[activity.type]}</Tag>
                    <span className="hidden text-xs text-zinc-500 sm:inline">{activity.minutes} min</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete “${module.title}”?`}
        confirmLabel="Delete module"
        danger
        busy={remove.isPending}
        error={remove.error?.message}
        confirmDisabled={completedItems.length > 0}
        onClose={() => {
          setConfirmDelete(false);
          remove.reset();
        }}
        onConfirm={() => remove.mutate()}
      >
        <p>
          The module and its {module.activities.length} {module.activities.length === 1 ? 'item' : 'items'} are removed from the draft, with their materials.
          Trainees keep the module until you publish.
        </p>
        {completedItems.length > 0 ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
            Trainees completed {completedItems.length} {completedItems.length === 1 ? 'item' : 'items'} in this module, so it cannot be deleted. This keeps their results and history.
            Move the other items to another module, or edit them.
          </p>
        ) : (
          submissions > 0 && <p>Handed-in work ({submissions}) and its reviews are kept.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
