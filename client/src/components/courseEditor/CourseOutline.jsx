// The icons.
import { ClipboardCheck, FileStack, Flag, Info, Plus } from 'lucide-react';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// The assessment kinds.
import { ACTIVITY_TYPES, ASSESSMENT_TYPES } from '@/constants/learning';
// cn joins class names.
import { cn } from '@/lib/cn';

/** One row of the outline. active: the open item (aria-current tells screen readers). */
function OutlineButton({ active, onClick, depth = 0, icon: Icon, children, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-emerald-700',
        depth === 0 ? 'pl-2 font-medium' : 'pl-7',
        // The open item: a light green background and a green bar on the left.
        active ? 'bg-emerald-50 text-emerald-900 shadow-[inset_3px_0_0_0_var(--color-emerald-700)]' : 'text-zinc-700 hover:bg-zinc-100',
      )}
    >
      {Icon && <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {badge}
    </button>
  );
}

/** The items of one module as outline rows. */
function ActivityRows({ module, selection, onSelect }) {
  return module.activities.map((activity) => (
    <li key={activity.id}>
      <OutlineButton
        depth={1}
        icon={ACTIVITY_ICONS[activity.type]}
        active={selection === `activity:${activity.id}`}
        onClick={() => onSelect(`activity:${activity.id}`)}
        badge={ASSESSMENT_TYPES.includes(activity.type) ? <span className="text-[0.65rem] font-medium text-sky-800">Test</span> : null}
      >
        {activity.title}
      </OutlineButton>
    </li>
  ));
}

/**
 * The left panel of the editor: course information, the modules with their lessons and assessments,
 * the fixed "Final assessment" block after the modules, and the overviews of all materials and all
 * assessments. selection is the open section, like "module:chp_1" or "new-final:quiz".
 */
export default function CourseOutline({ data, selection, onSelect }) {
  const materialCount = data.course.materialCount;
  const assessmentCount = data.course.assessmentCount;
  // The normal modules, and the final assessment module (always last).
  const modules = data.modules.filter((module) => !module.isFinal);
  const finalModule = data.modules.find((module) => module.isFinal);
  // Which final items exist already.
  const hasFinal = (type) => finalModule?.activities.some((activity) => activity.type === type);
  return (
    <nav aria-label="Course outline" className="space-y-4">
      <ul className="space-y-0.5">
        <li><OutlineButton icon={Info} active={selection === 'details'} onClick={() => onSelect('details')}>Course information</OutlineButton></li>
        <li><OutlineButton icon={FileStack} active={selection === 'materials'} onClick={() => onSelect('materials')} badge={<span className="text-xs text-zinc-500 tabular-nums">{materialCount}</span>}>All materials</OutlineButton></li>
        <li><OutlineButton icon={ClipboardCheck} active={selection === 'assessments'} onClick={() => onSelect('assessments')} badge={<span className="text-xs text-zinc-500 tabular-nums">{assessmentCount}</span>}>All assessments</OutlineButton></li>
      </ul>

      <div>
        <p className="px-2 pb-1 text-xs font-medium tracking-wide text-zinc-500 uppercase">Modules ({modules.length})</p>
        <ol className="space-y-1">
          {modules.map((module, index) => (
            <li key={module.id}>
              <OutlineButton active={selection === `module:${module.id}`} onClick={() => onSelect(`module:${module.id}`)}>
                {index + 1}. {module.title}
              </OutlineButton>
              <ol className="mt-0.5 space-y-0.5">
                <ActivityRows module={module} selection={selection} onSelect={onSelect} />
                <li>
                  <OutlineButton depth={1} icon={Plus} active={selection === `new-activity:${module.id}`} onClick={() => onSelect(`new-activity:${module.id}`)}>
                    <span className="text-emerald-800">Add lesson or assessment</span>
                  </OutlineButton>
                </li>
              </ol>
            </li>
          ))}
        </ol>
        <div className="mt-2">
          <OutlineButton icon={Plus} active={selection === 'new-module'} onClick={() => onSelect('new-module')}>
            <span className="text-emerald-800">Add module</span>
          </OutlineButton>
        </div>
      </div>

      {/* The fixed final section: one final quiz, then one final assignment. */}
      {finalModule && (
        <div className="border-t border-zinc-200 pt-3">
          <OutlineButton icon={Flag} active={selection === `module:${finalModule.id}`} onClick={() => onSelect(`module:${finalModule.id}`)}>
            Final assessment
          </OutlineButton>
          <ol className="mt-0.5 space-y-0.5">
            <ActivityRows module={finalModule} selection={selection} onSelect={onSelect} />
            {!hasFinal(ACTIVITY_TYPES.QUIZ) && (
              <li>
                <OutlineButton depth={1} icon={Plus} active={selection === 'new-final:quiz'} onClick={() => onSelect('new-final:quiz')}>
                  <span className="text-emerald-800">Add final quiz</span>
                </OutlineButton>
              </li>
            )}
            {!hasFinal(ACTIVITY_TYPES.ASSIGNMENT) && (
              <li>
                <OutlineButton depth={1} icon={Plus} active={selection === 'new-final:assignment'} onClick={() => onSelect('new-final:assignment')}>
                  <span className="text-emerald-800">Add final assignment</span>
                </OutlineButton>
              </li>
            )}
          </ol>
        </div>
      )}
    </nav>
  );
}
