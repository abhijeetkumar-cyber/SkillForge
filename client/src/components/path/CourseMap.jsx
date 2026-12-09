// Icons for the three course states: check (done), apple (next), lock (locked).
import { Apple, CheckCircle2, Lock } from 'lucide-react';
// One colour per level, for the level dots.
import { STAGE_THEME } from '@/components/path/stageTheme';
// The status values and their labels.
import { PATH_COURSE_STATUS, PATH_COURSE_STATUS_LABELS } from '@/constants/learningPaths';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The icon and colours of each status.
const STATUS_STYLE = {
  [PATH_COURSE_STATUS.COMPLETED]: { icon: CheckCircle2, className: 'bg-emerald-100 text-emerald-800' },
  [PATH_COURSE_STATUS.CURRENT]: { icon: Apple, className: 'bg-red-100 text-red-800' },
  [PATH_COURSE_STATUS.LOCKED]: { icon: Lock, className: 'bg-slate-100 text-slate-600' },
};

/**
 * Every course of the path as a list, level by level. It is the keyboard and screen
 * reader version of the board: each row is a button that opens the course in the quest card.
 * courses:    the courses of the path.
 * stages:     the level list.
 * selectedId: the course open in the quest card.
 * onSelect:   called with a course id.
 */
export default function CourseMap({ courses, stages, selectedId, onSelect }) {
  // One block per level that has courses.
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      {stages
        .filter((stage) => stage.courseCount > 0)
        .map((stage) => (
          <section key={stage.id} aria-labelledby={`map-${stage.id}`}>
            {/* The level heading with its colour dot and count. */}
            <h3 id={`map-${stage.id}`} className="flex items-center gap-2 text-sm font-bold text-ink">
              <span className="size-2.5 rounded-full" style={{ backgroundColor: STAGE_THEME[stage.id].dot }} aria-hidden="true" />
              Level {stage.level}: {stage.label}
              <span className="font-semibold text-slate-500 tabular-nums">
                ({stage.completedCount}/{stage.courseCount})
              </span>
            </h3>
            {/* The courses of this level, in order. */}
            <ol className="mt-2 grid grid-cols-1 gap-1.5">
              {courses
                .filter((course) => course.stage === stage.id)
                .map((course) => {
                  // The icon and colours of this course's status.
                  const style = STATUS_STYLE[course.status];
                  const StatusIcon = style.icon;
                  // true when this course is open in the quest card.
                  const isSelected = course.id === selectedId;
                  return (
                    <li key={course.id}>
                      {/* aria-current tells screen readers which course is open. */}
                      <button
                        type="button"
                        onClick={() => onSelect(course.id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={cn(
                          'focus-ring flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm transition-colors duration-150',
                          isSelected ? 'border-orange-500 bg-orange-50' : 'border-transparent hover:bg-slate-50',
                        )}
                      >
                        {/* The course number. */}
                        <span className="w-6 shrink-0 text-right font-display text-xs font-bold text-slate-500">{course.order}</span>
                        {/* The title. min-w-0 + truncate keeps long titles on one line. */}
                        <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{course.title}</span>
                        {/* The status chip with icon and text (not colour alone). */}
                        <span className={cn('flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold', style.className)}>
                          <StatusIcon className="size-3.5" aria-hidden="true" />
                          {PATH_COURSE_STATUS_LABELS[course.status]}
                        </span>
                      </button>
                    </li>
                  );
                })}
            </ol>
          </section>
        ))}
    </div>
  );
}
