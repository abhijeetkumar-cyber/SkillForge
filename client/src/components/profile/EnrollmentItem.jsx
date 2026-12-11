// Link goes to another page without a full reload.
import { Link } from 'react-router';
// The map pin icon for the "Open course" link.
import { MapPinned } from 'lucide-react';
// Shared UI building blocks: a small colored label, a progress bar, and the button classes for a link.
import { Badge, ProgressBar, buttonClasses } from '@/components/ui';
// The readable name of each topic.
import { RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// Training constants: why a person has a course (source), the progress states, and their readable names.
import {
  ENROLLMENT_SOURCES,
  ENROLLMENT_SOURCE_LABELS,
  ENROLLMENT_STATUS,
  ENROLLMENT_STATUS_LABELS,
} from '@/constants/training';
// Date helpers: formatDate gives a date, formatRelative gives text like "in 3 days".
import { formatDate, formatRelative } from '@/lib/dates';
// cn joins CSS class names and skips empty ones (false, null, undefined).
import { cn } from '@/lib/cn';

// The badge color for each source: mandatory (orange), assigned by a manager or trainer (blue),
// and old self-enrolled rows (grey).
const SOURCE_VARIANTS = {
  [ENROLLMENT_SOURCES.MANDATORY]: 'warning',
  [ENROLLMENT_SOURCES.MANAGER]: 'info',
  [ENROLLMENT_SOURCES.TRAINER]: 'info',
  [ENROLLMENT_SOURCES.SELF]: 'neutral',
};

/** The status badge: overdue wins over the progress status. */
// A small component used only in this file.
function StatusBadge({ enrollment }) {
  // An overdue course always shows a red "Overdue" badge. "return" stops the function here.
  if (enrollment.isOverdue) return <Badge variant="danger" dot>Overdue</Badge>;
  // Pick the color for the status: build a small object and read one key from it right away.
  const variant = {
    [ENROLLMENT_STATUS.COMPLETED]: 'success',
    [ENROLLMENT_STATUS.IN_PROGRESS]: 'brand',
    [ENROLLMENT_STATUS.NOT_STARTED]: 'neutral',
  }[enrollment.status];
  // The badge with the readable status, like "In progress".
  return (
    <Badge variant={variant} dot>
      {ENROLLMENT_STATUS_LABELS[enrollment.status]}
    </Badge>
  );
}

/** The line about dates: completed, overdue, or due. */
function DateLine({ enrollment }) {
  // A finished course: show the completion date.
  if (enrollment.completedAt) {
    // A Fragment (<> </>) returns text and an expression without an extra element.
    return (
      <>
        Completed {formatDate(enrollment.completedAt)}
        {/* Add the quiz score only when there is one. null means the course has no quiz score. */}
        {enrollment.quizScore !== null && ` · Quiz score ${enrollment.quizScore}%`}
      </>
    );
  }
  // No due date: a component may also return plain text.
  if (!enrollment.dueDate) return 'No due date';
  // A due date. cn() adds red text when overdue, or amber text when due soon.
  return (
    <span className={cn(enrollment.isOverdue && 'font-semibold text-red-700', enrollment.isDueSoon && 'font-semibold text-amber-800')}>
      {/* "Was due" for overdue courses, otherwise "Due". Then the relative time and the date. */}
      {enrollment.isOverdue ? 'Was due' : 'Due'} {formatRelative(enrollment.dueDate)} ({formatDate(enrollment.dueDate)})
    </span>
  );
}

/** One course in a person's training list, with its progress. */
// enrollment: one course of the person, with progress, dates and status.
// canOpen: true shows the "Open course" link (only on the user's own profile).
export default function EnrollmentItem({ enrollment, canOpen = false }) {
  // Take the course object out of the enrollment (destructuring).
  const { course } = enrollment;
  // true when the person finished the course.
  const isCompleted = enrollment.status === ENROLLMENT_STATUS.COMPLETED;

  // An <article> styled as a white card (index.css card).
  // An overdue course gets a light red surface and a red band on its left edge, so it stands out.
  return (
    <article className={cn('card relative overflow-hidden p-4 sm:p-5', enrollment.isOverdue && 'bg-red-50 pl-6 sm:pl-7')}>
      {/* The red band of an overdue course. Decoration only: */}
      {/* the "Overdue" badge says the same in words. */}
      {enrollment.isOverdue && (
        <span className="absolute inset-y-0 left-0 w-1.5 bg-red-600" aria-hidden="true" />
      )}
      {/* The top row: status badge, source badge and topic. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge enrollment={enrollment} />
        {/* Why the person has this course, like "Mandatory". */}
        <Badge variant={SOURCE_VARIANTS[enrollment.source]}>{ENROLLMENT_SOURCE_LABELS[enrollment.source]}</Badge>
        {/* The topic of the course, in small capital letters. */}
        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {RESOURCE_TOPIC_LABELS[course.categoryId]}
        </span>
      </div>

      {/* The course title. */}
      <h3 className="mt-2 text-base font-semibold text-ink">{course.title}</h3>
      {/* Course facts: lessons and length, then the trainer and who assigned it, when known. */}
      <p className="mt-0.5 text-sm text-slate-600">
        {course.lessonCount} lessons · {course.durationMinutes} min
        {course.trainer && ` · ${course.trainer.name}`}
        {/* "Assigned by" only for courses a manager or a trainer assigned. */}
        {enrollment.assignedBy && enrollment.source !== ENROLLMENT_SOURCES.MANDATORY && ` · Assigned by ${enrollment.assignedBy.name}`}
      </p>

      {/* The progress bar: lessons done out of all lessons. Green when completed. */}
      {/* label: the text above the bar. showValue: also show the percent. */}
      <ProgressBar
        className="mt-4"
        size="sm"
        variant={isCompleted ? 'success' : 'brand'}
        label={`${enrollment.completedLessonCount} of ${course.lessonCount} lessons`}
        value={enrollment.completedLessonCount}
        max={course.lessonCount}
        showValue
      />

      {/* The bottom row: the date line, and the last activity on the right. */}
      <div className="mt-3 flex flex-col gap-1 text-sm text-slate-600 sm:flex-row sm:justify-between">
        <p>
          <DateLine enrollment={enrollment} />
        </p>
        {/* Last activity, only for unfinished courses that were started. */}
        {!isCompleted && enrollment.lastActivityAt && (
          <p className="text-slate-500">Last activity {formatRelative(enrollment.lastActivityAt)}</p>
        )}
      </div>

      {/* The link to the course page, only for the person's own courses. */}
      {canOpen && (
        <Link
          to={`/courses/${course.id}`}
          className={buttonClasses({ variant: isCompleted ? 'outline' : 'secondary', size: 'sm', className: 'mt-4' })}
        >
          {/* Decoration only, hidden from screen readers. */}
          <MapPinned className="size-4" aria-hidden="true" />
          {/* Finished courses open for review. */}
          {isCompleted ? 'Review course' : 'Open course'}
        </Link>
      )}
    </article>
  );
}
