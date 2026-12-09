// Link opens the course page without a full reload.
import { Link } from 'react-router';
// Icons for the facts row.
import { BookOpen, Clock, Layers } from 'lucide-react';
// The status sticker and the topic look.
import CourseStatusTag from '@/components/courses/CourseStatusTag';
import { topicLook } from '@/components/courses/topicLooks';
// UI kit parts.
import { Avatar, ProgressBar } from '@/components/ui';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * One course as a little island card of the course world: a coloured hill band with the topic
 * picture, the status sticker, the title, the trainer, the progress and the facts. The whole
 * card is one link to the course page (the title link is stretched over the card).
 *
 * course: a catalogue course from getCourseCatalog() (with enrollment and pathStatus).
 */
export default function CourseCard({ course, className }) {
  const look = topicLook(course.categoryId);
  const Icon = look.icon;
  return (
    <article className={cn('card card-lift relative flex h-full flex-col overflow-hidden', className)}>
      {/* The hill band with the topic picture. The wavy bottom edge is an SVG. Decoration only. */}
      <div className={cn('relative h-24 border-b-2 border-ink', look.band)} aria-hidden="true">
        <span className="float-bob absolute top-4 left-4 grid size-14 place-items-center rounded-2xl border-[3px] border-ink bg-paper text-ink shadow-[0_3px_0_0_var(--color-ink)]">
          <Icon className="size-7" />
        </span>
        {/* Two little hills on the right. */}
        <span className="absolute right-6 -bottom-6 size-16 rounded-full border-2 border-ink bg-grass-500" />
        <span className="absolute right-16 -bottom-8 size-14 rounded-full border-2 border-ink bg-grass-300" />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <CourseStatusTag status={course.pathStatus} />
          <span className="text-xs font-semibold text-slate-600">{course.categoryLabel}</span>
        </div>
        <h3 className="text-lg leading-snug font-bold">
          {/* The stretched link: its ::after covers the whole card, so the card is one click target. */}
          <Link to={`/courses/${course.id}`} className="focus-ring rounded after:absolute after:inset-0 after:content-['']">
            {course.title}
          </Link>
        </h3>
        {/* The trainer. */}
        {course.trainer && (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <Avatar name={course.trainer.name} src={course.trainer.avatarUrl} size="sm" decorative />
            <span className="min-w-0 truncate">
              Trainer <span className="font-semibold text-ink">{course.trainer.name}</span>
            </span>
          </p>
        )}
        {/* The progress for enrolled courses. */}
        <div className="mt-auto">
          {course.enrollment ? (
            <ProgressBar
              size="sm"
              variant={course.pathStatus === 'completed' ? 'success' : 'brand'}
              label={`${course.enrollment.completedLessonCount} of ${course.lessonCount} lessons`}
              value={course.enrollment.completedLessonCount}
              max={course.lessonCount}
              showValue
            />
          ) : (
            <p className="text-sm text-slate-600">Ask your manager or an admin to assign this course.</p>
          )}
          {/* The facts row. */}
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600" aria-label="Course facts">
            <li className="flex items-center gap-1">
              <BookOpen className="size-3.5" aria-hidden="true" /> {course.lessonCount} activities
            </li>
            <li className="flex items-center gap-1">
              <Layers className="size-3.5" aria-hidden="true" /> {course.chapterCount} chapters
            </li>
            <li className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" /> {course.durationMinutes} min
            </li>
          </ul>
        </div>
      </div>
    </article>
  );
}
