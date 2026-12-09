// Icons for the statuses.
import { Check, Lock, MapPin } from 'lucide-react';
// The look of each activity kind.
import { ACTIVITY_ICONS, ACTIVITY_LOOKS } from '@/components/learning/learningIcons';
// The activity kinds' names and the statuses.
import { ACTIVITY_STATUS, ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The tilt of each location sign, so the island looks hand-made. Decoration only.
const TILTS = ['-rotate-1', 'rotate-1', 'rotate-0'];

/**
 * One chapter of a course as a location on the course island: a small sign with the chapter
 * name, and its activities as stops. Each stop is drawn as its place: a storybook (lesson),
 * a cinema (video), a challenge board (quiz) or a workbench (assignment).
 *
 * chapter:  { id, title, order, activities: [{ id, type, title, minutes, xp?, status? }] }
 * onOpen:   called with an activity id; null in outline mode (not enrolled: nothing opens).
 */
export default function ChapterLocation({ chapter, onOpen, className }) {
  const done = chapter.activities.filter((activity) => activity.status === ACTIVITY_STATUS.COMPLETED).length;
  const total = chapter.activities.length;
  const isFinished = Boolean(onOpen) && done === total;
  return (
    <section className={cn('toon-panel flex flex-col p-4', className)} aria-labelledby={`chapter-${chapter.id}`}>
      {/* The location sign. */}
      <div className={cn('toon-sign -mt-8 mb-3 self-start rounded-xl px-3 py-1.5', TILTS[chapter.order % TILTS.length])}>
        <p className="font-display text-xs font-semibold tracking-wide text-sun-200 uppercase">Chapter {chapter.order}</p>
        <h3 id={`chapter-${chapter.id}`} className="text-base leading-tight font-bold text-paper">
          {chapter.title}
        </h3>
      </div>
      {/* The chapter progress, only when the learner is enrolled. */}
      {onOpen && (
        <p className={cn('mb-3 text-xs font-semibold', isFinished ? 'text-grass-700' : 'text-slate-600')}>
          {isFinished ? 'Location complete' : `${done} of ${total} done`}
        </p>
      )}
      {/* The stops of the chapter. */}
      <ol className="flex flex-col gap-2">
        {chapter.activities.map((activity) => {
          const Icon = ACTIVITY_ICONS[activity.type];
          const look = ACTIVITY_LOOKS[activity.type];
          const status = activity.status;
          // Completed stops open for review; the current one opens to do it; locked ones wait.
          const canOpen = Boolean(onOpen) && (status === ACTIVITY_STATUS.COMPLETED || status === ACTIVITY_STATUS.CURRENT);
          const body = (
            <>
              {/* The place picture of the activity kind. */}
              <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl border-2 border-ink text-ink', look.chip)} aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-ink">{activity.title}</span>
                <span className="block truncate text-xs text-slate-600">
                  {look.place} · {ACTIVITY_TYPE_LABELS[activity.type]} · {activity.minutes} min
                  {activity.xp ? ` · ${activity.xp} XP` : ''}
                  {activity.score !== null && activity.score !== undefined ? ` · ${activity.score}%` : ''}
                </span>
              </span>
              {/* The status mark. */}
              {status === ACTIVITY_STATUS.COMPLETED && (
                <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink bg-grass-300" aria-label="Completed">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
              )}
              {status === ACTIVITY_STATUS.CURRENT && <span className="toon-tag shrink-0 bg-sun-300">Do this next</span>}
              {status === ACTIVITY_STATUS.LOCKED && (
                <span className="grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink/40 bg-slate-100 text-slate-500" aria-label="Locked until the activities before it are done">
                  <Lock className="size-3" aria-hidden="true" />
                </span>
              )}
              {!status && <MapPin className="size-4 shrink-0 text-slate-500" aria-hidden="true" />}
            </>
          );
          return (
            <li key={activity.id}>
              {canOpen ? (
                // A button: it opens the activity dialog. The service decides what counts.
                <button
                  type="button"
                  onClick={() => onOpen(activity.id)}
                  className={cn(
                    'focus-ring flex w-full items-center gap-3 rounded-xl border-2 border-ink p-2 text-left transition-[translate,box-shadow] duration-150 ease-out-strong hover:-translate-y-0.5 hover:shadow-[0_3px_0_0_var(--color-ink)]',
                    status === ACTIVITY_STATUS.CURRENT ? 'bg-sun-200 shadow-[0_2px_0_0_var(--color-ink)]' : 'bg-paper',
                  )}
                >
                  {body}
                  <span className="sr-only">{status === ACTIVITY_STATUS.CURRENT ? ', open to start' : ', open to review'}</span>
                </button>
              ) : (
                <div className={cn('flex items-center gap-3 rounded-xl border-2 border-dashed border-ink/25 p-2', status === ACTIVITY_STATUS.LOCKED && 'opacity-80')}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
