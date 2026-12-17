// The address parts and links.
import { Link, useParams } from 'react-router';
// useQuery loads the course and the learner's progress.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { ArrowRight, Award, Check, CircleCheck, Clock, Flag, Lock, Route, Target, UserRound } from 'lucide-react';
// The course artwork.
import CourseArt from '@/components/courses/CourseArt';
// The course outline list (modules, lessons, final quiz, final assignment, completed).
import CourseOutlineList from '@/components/learn/CourseOutlineList';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// The page title over the forest, and the scroll entrance of the side panels.
import GroveHeader from '@/components/grove/GroveHeader';
import Reveal from '@/components/grove/Reveal';
// UI kit parts.
import { Alert, Avatar, Badge, ProgressBar, Spinner, buttonClasses } from '@/components/ui';
// The activity words.
import { ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// Glide the forest camera to the course's place.
import useWorldStation from '@/hooks/useWorldStation';
// The cache keys and the date text.
import { queryKeys } from '@/lib/queryClient';
import { formatDate } from '@/lib/dates';
// The course outline (everyone) and the learner's progress (assigned courses).
import { getCourseDetails } from '@/services/courseService';
import { getCourseLearning } from '@/services/courseLearningService';

/** Minutes as "3 h 20 min" or "45 min". */
function durationText(minutes) {
  if (!minutes) return '—';
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
}

/** The outline of a course the person does not have: titles only, no links. */
function BrowseOutline({ chapters }) {
  return (
    <ol className="flex flex-col gap-2">
      {chapters.map((chapter, index) => (
        <li key={chapter.id} className="rounded-2xl border border-line bg-white p-4">
          <p className="flex items-center gap-3 text-[0.9375rem] font-medium text-slate-900">
            {chapter.isFinal ? <Flag className="size-4 text-gold-700" aria-hidden="true" /> : <span className="grid size-7 place-items-center rounded-full bg-forest-100 font-serif text-sm text-forest-700" aria-hidden="true">{index + 1}</span>}
            {chapter.title}
          </p>
          <ul className="mt-3 flex flex-col gap-1.5 pl-1">
            {chapter.activities.map((activity) => {
              const Icon = ACTIVITY_ICONS[activity.type];
              return (
                <li key={activity.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <Icon className="size-4 shrink-0 text-forest-700/70" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{activity.title}</span>
                  <span className="text-xs text-slate-500">{ACTIVITY_TYPE_LABELS[activity.type]}</span>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/**
 * The course page: /courses/:courseId. The title over the forest (topic, title, short description, trainer,
 * duration, due date, progress and the Start or Continue button), then the outline: modules with their
 * lessons (each module opens and closes), the final quiz, the final assignment and "Completed". Beside it:
 * the course artwork, what you will learn (when the course has objectives), the trainer and the facts.
 * The button goes to the next unfinished item. A course of the path that is still locked says which course
 * opens it. People without the course see the outline only.
 */
export default function CourseDetailsPage() {
  useWorldStation('course');
  const { courseId } = useParams();
  const detailsQuery = useQuery({ queryKey: queryKeys.courseDetails(courseId), queryFn: () => getCourseDetails(courseId), retry: false });
  const canLearn = Boolean(detailsQuery.data?.permissions.canLearn);
  const learningQuery = useQuery({ queryKey: queryKeys.courseLearning(courseId), queryFn: () => getCourseLearning(courseId), enabled: canLearn, retry: false });

  if (detailsQuery.isPending || (canLearn && learningQuery.isPending)) {
    return (
      <div className="world-page container-page pt-10">
        <div className="toon-panel grid place-items-center p-10"><Spinner label="Loading the course" /></div>
      </div>
    );
  }
  // A locked course of the path (403 COURSE_LOCKED) names the course that opens it; other errors say what went wrong.
  const error = detailsQuery.error ?? learningQuery.error;
  if (error) {
    const isLocked = error.code === 'COURSE_LOCKED';
    return (
      <div className="world-page container-page pt-10">
        <title>Course | SkillForge</title>
        <div className="toon-panel max-w-2xl p-6 sm:p-8">
          <h1 className="flex items-center gap-3 text-3xl">
            {isLocked && <Lock className="size-6 text-gold-700" aria-hidden="true" />}
            {isLocked ? 'This course is locked' : 'This course cannot open'}
          </h1>
          <Alert variant={isLocked ? 'warning' : 'error'} className="mt-3">{error.message}</Alert>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to="/path" className={buttonClasses({ variant: 'primary' })}><Route className="size-4" aria-hidden="true" /> My learning path</Link>
            <Link to="/courses" className={buttonClasses({ variant: 'outline' })}>All courses</Link>
          </div>
        </div>
      </div>
    );
  }

  const { course, chapters, enrollment, certificate, permissions } = detailsQuery.data;
  const learning = learningQuery.data ?? null;
  const progress = learning?.progress ?? null;
  const isCompleted = permissions.isCompleted;
  // The next item to open, and the button text.
  const nextId = learning?.currentActivityId ?? null;
  const started = (progress?.completedCount ?? 0) > 0;
  // The first item of the course: where "Review course" starts after the course is completed.
  const firstId = learning?.chapters?.[0]?.activities?.[0]?.id ?? null;

  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      <title>{`${course.title} | SkillForge`}</title>

      <GroveHeader
        eyebrow={course.categoryLabel}
        title={course.title}
        description={course.description}
        actions={
          canLearn && !isCompleted && nextId ? (
            <Link to={`/courses/${course.id}/learn/${nextId}`} className={buttonClasses({ variant: 'game' })}>
              {started ? 'Continue' : 'Start course'} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : canLearn && isCompleted && firstId ? (
            // A completed course opens again for review, from its first item (nothing new is saved).
            <Link to={`/courses/${course.id}/learn/${firstId}`} className={buttonClasses({ variant: 'game' })}>
              Review course <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link to="/path" className="lux-btn-ghost min-h-11 px-5 text-sm"><Route className="size-4" aria-hidden="true" /> My learning path</Link>
          )
        }
      >
        {/* The facts and the progress under the title. */}
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ivory-50/80">
          {course.trainer && <li className="flex items-center gap-1.5"><UserRound className="size-4 text-gold-200" aria-hidden="true" /> {course.trainer.name}</li>}
          <li className="flex items-center gap-1.5"><Clock className="size-4 text-gold-200" aria-hidden="true" /> {durationText(course.durationMinutes)}</li>
          {enrollment?.dueDate && !isCompleted && <li className="flex items-center gap-1.5"><Target className="size-4 text-gold-200" aria-hidden="true" /> Due {formatDate(enrollment.dueDate)}</li>}
        </ul>
        {progress && (
          <div className="mt-4 max-w-md">
            <ProgressBar tone="dark" value={progress.completedCount} max={progress.totalCount} label={`${progress.completedCount} of ${progress.totalCount} items done`} showValue variant={isCompleted ? 'success' : 'brand'} />
          </div>
        )}
      </GroveHeader>

      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <section className="toon-panel p-5 sm:p-7" aria-labelledby="outline-title">
          <p className="grove-eyebrow">Modules and lessons</p>
          <h2 id="outline-title" className="mt-1 mb-5 text-2xl">Course outline</h2>
          {/* The completed course: said clearly. Its items open again for review; the results stay as they are. */}
          {isCompleted && (
            <div role="status" className="mb-4 flex items-start gap-3 rounded-2xl border border-gold-500/40 bg-gold-200/30 p-4">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gold-500 text-forest-950" aria-hidden="true"><Check className="size-4" /></span>
              <p className="text-sm text-slate-700">
                <span className="block font-medium text-slate-900">You completed this course{enrollment?.completedAt ? ` on ${formatDate(enrollment.completedAt)}` : ''}.</span>
                Open any item to review it: your results and certificate stay as they are. Your next course is on <Link to="/path" className="font-medium text-forest-700 underline decoration-gold-500/60 underline-offset-4">your path</Link>.
              </p>
            </div>
          )}
          {progress?.awaitingReview && (
            <Alert variant="info" title="Waiting for your trainer" className="mb-4">Everything is handed in. The course is completed when your trainer passes all of your work.</Alert>
          )}
          {learning ? (
            <CourseOutlineList courseId={course.id} learning={learning} />
          ) : (
            <>
              {!canLearn && <Alert variant="info" className="mb-4">This course is not assigned to you. Your manager or trainer can add it to your path.</Alert>}
              <BrowseOutline chapters={chapters} />
            </>
          )}
        </section>

        <aside className="flex flex-col gap-5">
          {/* The course artwork with the trainer under it. */}
          <Reveal className="toon-panel overflow-hidden">
            <CourseArt course={course} className="h-32" />
            {course.trainer && (
              <div className="flex items-center gap-3 p-5">
                <Avatar name={course.trainer.name} src={course.trainer.avatarUrl} size="md" decorative />
                <p className="min-w-0 text-sm leading-tight">
                  <span className="block text-xs text-slate-600">Your trainer</span>
                  <span className="block truncate font-medium text-slate-900">{course.trainer.name}</span>
                  {course.trainer.jobTitle && <span className="block truncate text-xs text-slate-500">{course.trainer.jobTitle}</span>}
                </p>
              </div>
            )}
          </Reveal>
          {course.objectives.length > 0 && (
            <Reveal as="section" delay={0.06} className="toon-panel p-5 sm:p-6" aria-labelledby="objectives-title">
              <p className="grove-eyebrow">Objectives</p>
              <h2 id="objectives-title" className="mt-1 text-xl">What you will learn</h2>
              <ul className="mt-4 flex flex-col gap-2.5 text-sm text-slate-700">
                {course.objectives.map((objective) => (
                  <li key={objective} className="flex items-start gap-2.5"><CircleCheck className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden="true" />{objective}</li>
                ))}
              </ul>
            </Reveal>
          )}
          <Reveal as="section" delay={0.12} className="toon-panel p-5 sm:p-6" aria-labelledby="facts-title">
            <p className="grove-eyebrow">Details</p>
            <h2 id="facts-title" className="mt-1 text-xl">About this course</h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 text-sm">
              {course.levelLabel && <div className="flex justify-between gap-3 border-b border-line pb-3"><dt className="text-slate-600">Level</dt><dd className="font-medium text-slate-900">{course.levelLabel}</dd></div>}
              <div className="flex justify-between gap-3 border-b border-line pb-3"><dt className="text-slate-600">Items</dt><dd className="font-medium text-slate-900">{course.lessonCount}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-600">To complete</dt><dd className="text-right font-medium text-slate-900">Pass the final quiz and the final assignment</dd></div>
              {course.prerequisites && <div className="border-t border-line pt-3"><dt className="text-slate-600">Before you start</dt><dd className="mt-0.5 font-medium text-slate-900">{course.prerequisites}</dd></div>}
            </dl>
            {certificate && (
              <p className="mt-4 flex flex-wrap items-center gap-2 text-sm font-medium text-gold-700">
                <Award className="size-4" aria-hidden="true" /> Certificate issued {formatDate(certificate.issuedAt)}
                {certificate.expiresAt && <Badge variant="neutral">valid to {formatDate(certificate.expiresAt)}</Badge>}
              </p>
            )}
          </Reveal>
        </aside>
      </div>
    </div>
  );
}
