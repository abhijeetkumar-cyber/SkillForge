// Link opens an activity page.
import { Link } from 'react-router';
// Icons.
import { Award, Check, ChevronDown, Flag, Hourglass, Lock } from 'lucide-react';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// The activity kinds, their words and the statuses.
import { ACTIVITY_STATUS, ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES } from '@/constants/learning';
// The review states.
import { REVIEW_STATUS } from '@/constants/courses';
// cn joins class names.
import { cn } from '@/lib/cn';

/** The label of a final item: "Final quiz" or "Final assignment". */
function finalLabelOf(activity) {
  return activity.type === ACTIVITY_TYPES.QUIZ ? 'Final quiz' : 'Final assignment';
}

/** One activity row: its state mark, its kind, its title; a link when it can open. */
function ActivityRow({ courseId, activity, activeId, canOpen }) {
  const Icon = ACTIVITY_ICONS[activity.type];
  const isLocked = activity.status === ACTIVITY_STATUS.LOCKED;
  const isDone = activity.status === ACTIVITY_STATUS.COMPLETED;
  const isCurrent = activity.status === ACTIVITY_STATUS.CURRENT;
  const isActive = activity.id === activeId;
  const waiting = activity.review === REVIEW_STATUS.PENDING;
  // The state in words, for screen readers and the small line under the title.
  const stateText = isDone ? (waiting ? 'Handed in, waiting for review' : 'Completed') : isCurrent ? 'Next up' : 'Locked';
  const body = (
    <>
      {/* The mark: gold with a tick when done (an hourglass while it waits for review), emerald for the
          next item, a quiet grey with a lock for the rest. */}
      <span
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-full',
          isDone ? (waiting ? 'bg-gold-200 text-gold-700' : 'bg-gold-500 text-forest-950') : isCurrent ? 'bg-forest-700 text-white shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-forest-700)_15%,transparent)]' : 'bg-slate-100 text-slate-500',
        )}
        aria-hidden="true"
      >
        {isDone ? (waiting ? <Hourglass className="size-3.5" /> : <Check className="size-3.5" />) : isLocked ? <Lock className="size-3.5" /> : <Icon className="size-3.5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm font-medium', isLocked ? 'text-slate-500' : 'text-slate-900')}>{activity.isFinal ? `${finalLabelOf(activity)}: ${activity.title}` : activity.title}</span>
        <span className="block text-xs text-slate-600">
          {ACTIVITY_TYPE_LABELS[activity.type]} · {activity.minutes} min · <span className={cn(isCurrent && 'font-medium text-forest-700')}>{stateText}</span>
        </span>
      </span>
    </>
  );
  // The open item: soft sage with a gold line on its left edge.
  const rowClass = cn('flex items-center gap-3 rounded-xl px-2.5 py-2', isActive && 'bg-forest-100/80 shadow-[inset_3px_0_0_0_var(--color-gold-500)]');
  // A row opens when the course is open and the activity is not locked.
  if (!canOpen || isLocked) return <div className={rowClass}>{body}</div>;
  return (
    <Link
      to={`/courses/${courseId}/learn/${activity.id}`}
      aria-current={isActive ? 'page' : undefined}
      className={cn(rowClass, 'transition-colors duration-150 hover:bg-forest-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500')}
    >
      {body}
    </Link>
  );
}

/**
 * The course outline as an expandable list: modules with their lessons, then the final quiz, the final
 * assignment, and "Completed" at the end. Used on the course page and next to every lesson.
 * A module opens and closes with a short height change (grove-details) and its arrow turns.
 * Completed modules have a gold number, the module of the next item an emerald one.
 * learning: getCourseLearning(). activeId: the open activity (highlighted). canOpen: false shows no links.
 * A completed course keeps its links: its items open again for review (4.86).
 */
export default function CourseOutlineList({ courseId, learning, activeId = null, canOpen = true, className }) {
  const modules = learning.chapters.filter((chapter) => !chapter.isFinal);
  const finalChapter = learning.chapters.find((chapter) => chapter.isFinal);
  const { isCompleted, awaitingReview } = learning.progress;
  return (
    <nav aria-label="Course outline" className={cn('flex flex-col gap-2.5', className)}>
      <ol className="flex flex-col gap-2.5">
        {modules.map((chapter, index) => {
          const done = chapter.activities.filter((activity) => activity.status === ACTIVITY_STATUS.COMPLETED).length;
          const allDone = chapter.activities.length > 0 && done === chapter.activities.length;
          // The module with the open activity or the next activity starts open.
          const hasCurrent = chapter.activities.some((activity) => activity.id === activeId || activity.status === ACTIVITY_STATUS.CURRENT);
          return (
            <li key={chapter.id}>
              <details open={hasCurrent || undefined} className="grove-details group rounded-2xl border border-line bg-white">
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 transition-colors duration-150 hover:bg-ivory-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500 [&::-webkit-details-marker]:hidden">
                  {/* The module number: gold when every item is done, emerald for the module of the next item. */}
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full font-serif text-sm',
                      allDone ? 'bg-gold-500 text-forest-950' : hasCurrent ? 'bg-forest-700 text-white' : 'bg-forest-100 text-forest-700',
                    )}
                    aria-hidden="true"
                  >
                    {allDone ? <Check className="size-4" /> : index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem] font-medium break-words text-slate-900">{chapter.title}</span>
                    <span className="block text-xs text-slate-600">{done} of {chapter.activities.length} done</span>
                  </span>
                  {/* The arrow turns when the module opens. sr-only words say what a click does. */}
                  <span className="sr-only group-open:hidden">Show items</span>
                  <span className="sr-only hidden group-open:inline">Hide items</span>
                  <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform duration-300 ease-out-strong group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <ol className="flex flex-col gap-0.5 border-t border-line px-2 py-2">
                  {chapter.activities.map((activity) => (
                    <li key={activity.id}><ActivityRow courseId={courseId} activity={activity} activeId={activeId} canOpen={canOpen} /></li>
                  ))}
                </ol>
              </details>
            </li>
          );
        })}
      </ol>

      {/* The final assessment: the final quiz, then the final assignment, on a soft gold surface. */}
      {finalChapter && finalChapter.activities.length > 0 && (
        <section aria-labelledby={`final-${courseId}`} className="rounded-2xl border border-gold-500/30 bg-gold-200/25 p-2">
          <h3 id={`final-${courseId}`} className="flex items-center gap-2 px-2.5 pt-1.5 pb-1 font-display text-sm font-semibold text-gold-700">
            <Flag className="size-4" aria-hidden="true" /> Final assessment
          </h3>
          <ol className="flex flex-col gap-0.5">
            {finalChapter.activities.map((activity) => (
              <li key={activity.id}><ActivityRow courseId={courseId} activity={activity} activeId={activeId} canOpen={canOpen} /></li>
            ))}
          </ol>
        </section>
      )}

      {/* The end of the course: gold when completed. */}
      <div className={cn('flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3', isCompleted ? 'border-gold-500/60 bg-gold-200/30' : 'border-slate-300')}>
        <span className={cn('grid size-8 place-items-center rounded-full', isCompleted ? 'bg-gold-500 text-forest-950' : 'bg-slate-100 text-slate-500')} aria-hidden="true">
          <Award className="size-4" />
        </span>
        <span className="text-sm">
          <span className="block font-medium text-slate-900">Completed</span>
          <span className="block text-xs text-slate-600">
            {isCompleted ? 'You completed this course.' : awaitingReview ? 'Everything is handed in. Your trainer reviews it.' : 'Pass the final quiz and the final assignment.'}
          </span>
        </span>
      </div>
    </nav>
  );
}
