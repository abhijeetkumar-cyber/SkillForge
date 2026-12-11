// Link opens the course page without a full reload.
import { Link } from 'react-router';
// Icons for the facts row and the action.
import { ArrowRight, BookOpen, Clock, Layers } from 'lucide-react';
// The course artwork, the status label.
import CourseArt from '@/components/courses/CourseArt';
import CourseStatusTag from '@/components/courses/CourseStatusTag';
// UI kit parts.
import { Avatar, ProgressBar } from '@/components/ui';
// The text of a course nobody assigned to the learner.
import { ASSIGN_REQUEST_TEXT } from '@/constants/training';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/** The words of the card action for each place on the path. */
function actionWord(course) {
  if (course.pathStatus === 'completed') return 'Review course';
  if (!course.enrollment) return 'View course';
  return course.enrollment.completedLessonCount > 0 ? 'Continue' : 'Start course';
}

/**
 * One course as a card: the course artwork (the trainer's picture, or a drawn forest band), the status,
 * the topic, the title, a short description, the trainer, the progress, the facts and the action
 * ("Start course", "Continue", "Review course" or "View course"). The whole card is one link to the course
 * page (the title link is stretched over the card); the action line is part of that link, not a second one.
 *
 * course: a catalogue course from getCourseCatalog() (with enrollment and pathStatus).
 */
export default function CourseCard({ course, className }) {
  return (
    <article className={cn('card card-lift group relative flex h-full flex-col overflow-hidden', className)}>
      <CourseArt course={course} className="h-24" />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <CourseStatusTag status={course.pathStatus} />
          <span className="text-xs text-slate-600">{course.categoryLabel}</span>
        </div>
        <h3 className="text-lg leading-snug">
          {/* The stretched link: its ::after covers the whole card, so the card is one click target. */}
          <Link to={`/courses/${course.id}`} className="rounded after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
            {course.title}
          </Link>
        </h3>
        {/* The first lines of the description (two lines at most). */}
        {course.description && <p className="line-clamp-2 text-sm leading-6 text-slate-600">{course.description}</p>}
        {/* The trainer. */}
        {course.trainer && (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Avatar name={course.trainer.name} src={course.trainer.avatarUrl} size="xs" decorative />
            <span className="min-w-0 truncate">
              <span className="font-medium text-slate-800">{course.trainer.name}</span>
            </span>
          </p>
        )}
        {/* The progress for enrolled courses: gold when completed, emerald while in progress. */}
        <div className="mt-auto pt-1">
          {course.enrollment ? (
            <ProgressBar
              size="sm"
              variant={course.pathStatus === 'completed' ? 'success' : 'brand'}
              label={`${course.enrollment.completedLessonCount} of ${course.lessonCount} items`}
              value={course.enrollment.completedLessonCount}
              max={course.lessonCount}
              showValue
            />
          ) : (
            <p className="text-sm text-slate-600">{ASSIGN_REQUEST_TEXT}.</p>
          )}
          {/* The facts row and the action. */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="Course facts">
              <li className="flex items-center gap-1">
                <BookOpen className="size-3.5" aria-hidden="true" /> {course.lessonCount} items
              </li>
              <li className="flex items-center gap-1">
                <Layers className="size-3.5" aria-hidden="true" /> {course.chapterCount} modules
              </li>
              <li className="flex items-center gap-1">
                <Clock className="size-3.5" aria-hidden="true" /> {course.durationMinutes} min
              </li>
            </ul>
            {/* The action word (the card link does the work). The arrow moves a little on hover. */}
            <span className="inline-flex items-center gap-1 text-sm font-medium text-forest-700" aria-hidden="true">
              {actionWord(course)}
              <ArrowRight className="size-3.5 transition-transform duration-200 ease-out-strong group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
