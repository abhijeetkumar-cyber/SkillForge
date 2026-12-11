// useState keeps the chosen type.
import { useState } from 'react';
// The plain kit.
import { Panel, StaffButton } from '@/components/staff';
// The form, its empty values and the type list.
import ActivityForm from '@/components/courseEditor/ActivityForm';
import { ACTIVITY_TYPE_OPTIONS, newActivityValues } from '@/components/courseEditor/activityFormValues';
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// cn joins class names.
import { cn } from '@/lib/cn';
// The builder service.
import { addActivity } from '@/services/courseBuilderService';
// The activity kinds.
import { ACTIVITY_TYPES } from '@/constants/learning';

// The kinds the final module holds: one final quiz and one final assignment.
const FINAL_TYPES = [ACTIVITY_TYPES.QUIZ, ACTIVITY_TYPES.ASSIGNMENT];
// The title of each new final item.
const FINAL_TITLES = { [ACTIVITY_TYPES.QUIZ]: 'Final quiz', [ACTIVITY_TYPES.ASSIGNMENT]: 'Final assignment' };

/**
 * Add a lesson or an assessment to a module: first the type, then its form. Saving opens the new item.
 * fixedType: skip the type choice (the "Add final quiz" and "Add final assignment" buttons).
 * The final module offers only the final quiz and the final assignment that it does not have yet.
 */
export default function NewActivityEditor({ courseId, module, onSelect, onDirtyChange, fixedType = null }) {
  const [type, setType] = useState(fixedType);
  // The types this module takes: all of them, or the free final slots.
  const options = module.isFinal
    ? ACTIVITY_TYPE_OPTIONS.filter((option) => FINAL_TYPES.includes(option.value) && !module.activities.some((activity) => activity.type === option.value))
    : ACTIVITY_TYPE_OPTIONS;
  const add = useBuilderMutation(courseId, (values) => addActivity(courseId, module.id, values), {
    success: 'Added to the draft.',
    toastErrors: false,
    onSuccess: (result) => onSelect(`activity:${result.createdId}`, { force: true }),
  });

  return (
    <Panel
      title={module.isFinal ? (type ? `Add the ${FINAL_TITLES[type].toLowerCase()}` : 'Add to the final assessment') : `Add to “${module.title}”`}
      description={type ? 'Fill in the item. You can add materials after you save it.' : 'Choose what to add.'}
    >
      {!type ? (
        <fieldset>
          <legend className="sr-only">Type</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {options.map((option) => {
              const Icon = ACTIVITY_ICONS[option.value];
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setType(option.value)}
                  className={cn('flex items-start gap-3 rounded-md border border-zinc-200 p-4 text-left hover:border-emerald-700 hover:bg-emerald-50/40 focus-visible:outline-2 focus-visible:outline-emerald-700')}
                >
                  <Icon className="mt-0.5 size-5 shrink-0 text-emerald-700" aria-hidden="true" />
                  <span>
                    <span className="block text-xs font-medium tracking-wide text-zinc-500 uppercase">{option.group}</span>
                    <span className="block font-medium text-zinc-900">{option.label}</span>
                    <span className="block text-sm text-zinc-600">{option.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div className="space-y-4">
          {!fixedType && <StaffButton variant="ghost" size="sm" onClick={() => setType(null)}>← Choose another type</StaffButton>}
          <ActivityForm key={type} defaultValues={module.isFinal ? { ...newActivityValues(type), title: FINAL_TITLES[type] } : newActivityValues(type)} submitLabel="Add to draft" onSubmit={(values) => add.mutateAsync(values)} onCancel={() => onSelect(`module:${module.id}`)} onDirtyChange={onDirtyChange} />
        </div>
      )}
    </Panel>
  );
}
