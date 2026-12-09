// Icons: apple (the action), clock (hours), lightning (XP), lock, check and trophy.
import { Apple, CheckCircle2, Clock, Lock, Trophy, Zap } from 'lucide-react';
// One colour per level, for the level chip.
import { STAGE_THEME } from '@/components/path/stageTheme';
// UI kit parts.
import { Alert, Badge, Button } from '@/components/ui';
// The course status values.
import { PATH_COURSE_STATUS } from '@/constants/learningPaths';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * The quest card next to the board: the selected course and what the learner can do with it.
 *
 * course:         the selected course (from learningPathService).
 * courses:        every course of the path, to name the course that must come first.
 * track:          the track summary, for the "you are now a ..." message.
 * progress:       the progress object.
 * canComplete:    true when the learner may finish the next course (their own path).
 * isPreview:      true when this is not the learner's own path.
 * isCompleting:   true while the "complete" request runs.
 * isEating:       true while the snake animation runs.
 * onComplete:     called with the course when the learner presses the game button.
 * announcement:   a short text for screen readers after each course ("Course done ...").
 */
export default function QuestPanel({
  course,
  courses,
  track,
  progress,
  canComplete,
  isPreview,
  isCompleting,
  isEating,
  onComplete,
  announcement,
  className,
}) {
  // The status of the selected course.
  const isCurrent = course.status === PATH_COURSE_STATUS.CURRENT;
  const isCompleted = course.status === PATH_COURSE_STATUS.COMPLETED;
  const isLocked = course.status === PATH_COURSE_STATUS.LOCKED;
  // The course that must be finished before a locked one: the current course.
  const blocker = courses.find((candidate) => candidate.id === progress.currentCourseId);

  // A clay card. aria-labelledby names the section with the course title.
  return (
    <section aria-labelledby="quest-title" className={cn('clay p-5 sm:p-6', className)}>
      {/* The live region: screen readers read its text when it changes, without moving focus. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {/* The top row: "Quest 7 of 23" and the level chip in the level colour. */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-xs font-bold tracking-widest text-slate-500 uppercase">
          Quest {course.order} of {progress.totalCount}
        </p>
        <span className={cn('rounded-full border px-2.5 py-0.5 text-xs font-bold', STAGE_THEME[course.stage].chip)}>
          {course.stageLabel}
        </span>
      </div>

      {/* The course title and what the learner will be able to do. */}
      <h2 id="quest-title" className="mt-3 text-xl font-bold tracking-tight text-balance text-ink">
        {course.title}
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">{course.summary}</p>

      {/* Hours and XP reward, as two chips. */}
      <ul className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
        <li className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-slate-700">
          <Clock className="size-4" aria-hidden="true" />
          {course.hours} hours
        </li>
        <li className="flex items-center gap-1.5 rounded-xl bg-orange-100 px-3 py-1.5 text-orange-900">
          <Zap className="size-4" aria-hidden="true" />+{course.xp} XP
        </li>
      </ul>

      {/* What the learner can do, by status. */}
      <div className="mt-5">
        {/* The next course on the learner's own path: the big game button. */}
        {isCurrent && canComplete && (
          <>
            <Button
              variant="game"
              size="lg"
              fullWidth
              leftIcon={Apple}
              isLoading={isCompleting}
              loadingText="Saving"
              disabled={isEating}
              onClick={() => onComplete(course)}
            >
              {isEating ? 'Chomp!' : 'Mark complete and feed the snake'}
            </Button>
            {/* A note on what the button stands for in the demo. */}
            <p className="mt-2 text-xs text-slate-500">
              In the full app this happens when you pass the course quiz. Courses open one at a time, in order.
            </p>
          </>
        )}

        {/* The next course of a path the learner only previews. */}
        {isCurrent && isPreview && (
          <Alert variant="info" title="Preview">
            This is not your path, so you cannot finish its courses here.
          </Alert>
        )}

        {/* A finished course. */}
        {isCompleted && (
          <Badge variant="success" size="md" icon={CheckCircle2}>
            Completed. The snake ate this apple.
          </Badge>
        )}

        {/* A locked course: say which course comes first. */}
        {isLocked && (
          <p className="flex items-start gap-2 rounded-2xl bg-slate-100 p-3 text-sm text-slate-700">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>
              Locked. Finish quest {blocker?.order}: <strong>{blocker?.title}</strong> first.
            </span>
          </p>
        )}
      </div>

      {/* The whole path is done: a celebration message. */}
      {progress.isFinished && !isPreview && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl bg-amber-100 p-4 text-amber-950">
          <Trophy className="size-8 shrink-0 text-amber-600" aria-hidden="true" />
          <p className="text-sm font-semibold">
            Path complete. You are ready to work as a <strong>{track.name}</strong>.
          </p>
        </div>
      )}
    </section>
  );
}
