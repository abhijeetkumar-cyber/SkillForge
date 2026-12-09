// useState holds the open activity, the frozen pathway and the reset question.
import { useState } from 'react';
// Link goes back to the course list; useParams reads the course id from the address.
import { Link, useParams } from 'react-router';
// useQuery loads the course and the learning state; useQueryClient updates the cache after work is saved.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// react-hot-toast shows small messages.
import toast from 'react-hot-toast';
// Icons.
import { ArrowLeft, BookOpenCheck, Footprints, Lock, RotateCcw, Sparkles, Trophy, Zap } from 'lucide-react';
// The learning parts: the activity dialog, the chapter locations, the badges and the progress meter.
import ActivityModal from '@/components/learning/ActivityModal';
import BadgeGrid from '@/components/learning/BadgeGrid';
import ChapterLocation from '@/components/learning/ChapterLocation';
import ProgressRing from '@/components/learning/ProgressRing';
import { ACTIVITY_LOOKS } from '@/components/learning/learningIcons';
// The topic look (the course picture).
import { topicLook } from '@/components/courses/topicLooks';
// The 3D pathway.
import CoursePathway from '@/components/pathway/CoursePathway';
// The title sign.
import WorldSignboard from '@/components/world/WorldSignboard';
// UI kit parts.
import { Alert, Button, EmptyState, ProgressBar, Spinner, buttonClasses } from '@/components/ui';
// The activity statuses and kind names.
import { ACTIVITY_STATUS, ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// Fly the world camera to the course island.
import useWorldStation from '@/hooks/useWorldStation';
// Date text.
import { formatDate } from '@/lib/dates';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The requests.
import { getCourseDetails } from '@/services/courseService';
import { getCourseLearning, resetCourseProgress } from '@/services/courseLearningService';

// The pathway place of each activity status. Activities that wait for earlier ones show as
// "upcoming" markers ahead of the snake; gates are only for courses the learner is not enrolled in.
const PATH_STATUS = {
  [ACTIVITY_STATUS.COMPLETED]: 'completed',
  [ACTIVITY_STATUS.CURRENT]: 'current',
  [ACTIVITY_STATUS.LOCKED]: 'upcoming',
};

/** The pathway checkpoints of an enrolled learner, one per activity. */
function learningCheckpoints(learning, onOpen) {
  return learning.chapters.flatMap((chapter) =>
    chapter.activities.map((activity) => {
      const status = PATH_STATUS[activity.status];
      const canOpen = activity.status !== ACTIVITY_STATUS.LOCKED;
      return {
        id: activity.id,
        title: activity.title,
        subtitle: `${ACTIVITY_TYPE_LABELS[activity.type]} · ${activity.minutes} min`,
        status,
        accent: ACTIVITY_LOOKS[activity.type].accent,
        // Completed and current stops open the dialog; the others explain why they wait.
        onSelect: canOpen
          ? () => onOpen(activity.id)
          : () => toast('Finish the activities before this one first.', { icon: '🔒', id: 'activity-locked' }),
      };
    }),
  );
}

/** The pathway checkpoints in outline mode (not enrolled): every stop behind a gate. */
function outlineCheckpoints(details) {
  return details.chapters.flatMap((chapter) =>
    chapter.activities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      subtitle: `${ACTIVITY_TYPE_LABELS[activity.type]} · ${activity.minutes} min`,
      status: 'locked',
      accent: ACTIVITY_LOOKS[activity.type].accent,
      onSelect: () => toast('Ask your manager or an admin to assign this course.', { icon: '🔒', id: 'course-locked' }),
    })),
  );
}

/**
 * /courses/:courseId: one course as an island. The title sign shows the course, the trainer and
 * the progress; the 3D path has one checkpoint per lesson, video, quiz and assignment; the
 * chapters are locations below it. Clicking the current checkpoint opens the activity dialog,
 * and only when the service accepts the work (reading time, watch time, quiz grade, a real
 * answer) does the progress change. The snake eats its apple after that, never before.
 */
export default function CourseDetailsPage() {
  useWorldStation('course');
  const { courseId } = useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // The open activity, or null.
  const [activityId, setActivityId] = useState(null);
  // The pathway checkpoints while the dialog is open. They wait, so the snake eats the apple
  // after the dialog closes, where the learner can see it.
  const [frozenCheckpoints, setFrozenCheckpoints] = useState(null);
  // true while the "reset the demo" question shows.
  const [confirmReset, setConfirmReset] = useState(false);

  // The course and its outline (everyone who is logged in).
  const detailsQuery = useQuery({ queryKey: queryKeys.courseDetails(courseId), queryFn: () => getCourseDetails(courseId) });
  const details = detailsQuery.data;
  const canLearn = Boolean(details?.permissions.canLearn);
  // The learner's activities and progress (enrolled learners only).
  const learningQuery = useQuery({
    queryKey: queryKeys.courseLearning(courseId),
    queryFn: () => getCourseLearning(courseId),
    enabled: canLearn,
  });
  const learning = learningQuery.data;

  /** Refresh every page that shows training numbers. */
  function refreshTrainingNumbers() {
    // The course pages, the course list, the dashboard and the profiles (they start with 'users').
    queryClient.invalidateQueries({ queryKey: queryKeys.courseCatalog });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
    queryClient.invalidateQueries({ queryKey: queryKeys.people });
  }

  // The demo reset: back to the seeded progress.
  const resetMutation = useMutation({
    mutationFn: () => resetCourseProgress(courseId),
    onSuccess: (fresh) => {
      queryClient.setQueryData(queryKeys.courseLearning(courseId), fresh);
      refreshTrainingNumbers();
      setConfirmReset(false);
      toast.success('Demo progress reset.');
    },
    onError: (error) => toast.error(error.message),
  });

  /** Open an activity, and hold the pathway as it is until the dialog closes. */
  function openActivity(id) {
    if (!learning) return;
    setFrozenCheckpoints(learningCheckpoints(learning, openActivity));
    setActivityId(id);
  }

  /** The service accepted the work: save its answer in the cache and refresh the other pages. */
  function handleCompleted(result) {
    queryClient.setQueryData(queryKeys.courseLearning(courseId), result.learning);
    refreshTrainingNumbers();
    if (result.courseCompleted) toast.success('Course complete! Your certificate record is updated.');
  }

  /** Close the dialog. The native dialog can call this twice, so the second call does nothing. */
  function closeActivity() {
    if (activityId === null) return;
    setActivityId(null);
    // Let the pathway see the new progress: the snake now eats the apple of the finished stop.
    setFrozenCheckpoints(null);
  }

  // The checkpoints the pathway shows now.
  let checkpoints = [];
  if (frozenCheckpoints) checkpoints = frozenCheckpoints;
  else if (learning) checkpoints = learningCheckpoints(learning, openActivity);
  else if (details && !canLearn) checkpoints = outlineCheckpoints(details);

  // The chapters for the locations: with statuses when enrolled, the outline otherwise.
  const chapters = learning?.chapters ?? (details && !canLearn ? details.chapters : []);
  // The current activity (the "Continue" button opens it).
  const currentActivity = learning?.chapters.flatMap((chapter) => chapter.activities).find((activity) => activity.id === learning.currentActivityId) ?? null;
  const course = details?.course;
  const CourseIcon = course ? topicLook(course.categoryId).icon : BookOpenCheck;

  // A missing course or another error.
  const error = detailsQuery.error ?? learningQuery.error;
  if (error) {
    return (
      <div className="world-page container-page pt-8">
        <title>Course | SkillForge</title>
        <div className="toon-panel flex flex-col gap-4 p-6">
          <Alert variant="error" title={error.status === 404 ? 'Course not found' : 'This course could not load'}>
            {error.message}
          </Alert>
          <div className="flex flex-wrap gap-2">
            {error.status !== 404 && (
              <Button variant="outline" onClick={() => (detailsQuery.isError ? detailsQuery.refetch() : learningQuery.refetch())}>
                Try again
              </Button>
            )}
            <Link to="/courses" className={buttonClasses({ variant: 'primary' })}>
              <ArrowLeft className="size-4" aria-hidden="true" /> All courses
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Loading (the course, or the learning state of an enrolled learner).
  if (!details || (canLearn && !learning)) {
    return (
      <div className="world-page container-page pt-8">
        <title>Course | SkillForge</title>
        <div className="toon-panel grid place-items-center py-20">
          <Spinner size="lg" label="Loading the course" />
        </div>
      </div>
    );
  }

  const progress = learning?.progress;

  return (
    <div className="world-page container-page pt-8">
      <title>{`${course.title} | SkillForge`}</title>

      {/* Back to the course world. */}
      <Link to="/courses" className={buttonClasses({ variant: 'outline', size: 'sm', className: 'mb-4' })}>
        <ArrowLeft className="size-4" aria-hidden="true" /> All courses
      </Link>

      <WorldSignboard
        icon={CourseIcon}
        eyebrow={course.categoryLabel}
        title={course.title}
        description={`${course.trainer ? `Trainer ${course.trainer.name} · ` : ''}${course.lessonCount} activities in ${course.chapterCount} chapters · about ${course.durationMinutes} min`}
        actions={
          currentActivity && (
            <Button variant="game" leftIcon={Footprints} onClick={() => openActivity(currentActivity.id)}>
              {progress.completedCount === 0 ? 'Start the course' : 'Continue'}
            </Button>
          )
        }
      >
        {progress && (
          // The progress on the sign. The bar sits on a paper strip, so its label stays readable.
          <div className="rounded-xl bg-paper/95 p-3 text-ink">
            <ProgressBar
              size="md"
              variant={progress.isCompleted ? 'success' : 'brand'}
              label={`${progress.completedCount} of ${progress.totalCount} activities done`}
              value={progress.completedCount}
              max={progress.totalCount}
              showValue
            />
          </div>
        )}
      </WorldSignboard>

      {/* Not enrolled: the outline only. */}
      {!canLearn && (
        <Alert variant="info" title="You are not enrolled in this course" className="mt-6">
          You can look at the outline. Ask your manager or an admin to assign it, and every stop opens.
        </Alert>
      )}

      {/* The course is complete: the celebration panel, from the saved completion date. */}
      {progress?.isCompleted && (
        <section className="toon-panel enter mt-6 flex flex-col items-center gap-3 bg-sun-200 p-6 text-center sm:flex-row sm:text-left" aria-labelledby="complete-title">
          <span className="float-bob grid size-16 shrink-0 place-items-center rounded-2xl border-[3px] border-ink bg-sun-400 shadow-[0_3px_0_0_var(--color-ink)]" aria-hidden="true">
            <Trophy className="size-8" />
          </span>
          <div>
            <h2 id="complete-title" className="text-2xl font-bold">
              Course complete!
            </h2>
            <p className="text-sm font-medium text-ink">
              Finished {progress.completedAt ? formatDate(progress.completedAt) : ''} · {progress.xp} XP earned. Your snake has eaten every apple on this island.
            </p>
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-col gap-6">
        {/* The pathway of the activities. */}
        <section className="toon-panel overflow-hidden bg-sky-100/90" aria-labelledby="course-path-title">
          <div className="px-5 pt-5">
            <h2 id="course-path-title" className="text-2xl font-bold">
              The course path
            </h2>
            <p className="text-sm text-slate-600">
              {canLearn
                ? 'Each stop is one activity. Select the shining stop to do it, or a flag to review it.'
                : 'Each stop is one activity of the course.'}
            </p>
          </div>
          {checkpoints.length > 0 ? (
            <CoursePathway checkpoints={checkpoints} storageKey={`${user?.id}.course.${courseId}`} label={`The activities of ${course.title}`} />
          ) : (
            <EmptyState className="m-5" title="No activities yet" description="The trainer has not added activities to this course." headingLevel={3} />
          )}
        </section>

        {/* The side panel: progress, level and badges (enrolled learners only). */}
        {progress ? (
          <aside className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-[18rem_minmax(0,1fr)_16rem]" aria-label="Your progress in this course">
            <section className="toon-panel flex flex-col items-center gap-3 p-5 text-center">
              <ProgressRing percent={progress.percent} />
              <p className="flex items-center gap-1.5 font-display text-lg font-bold text-wood-700">
                <Zap className="size-5" aria-hidden="true" /> {progress.xp} / {progress.totalXp} XP
              </p>
              <p className="toon-tag bg-sky-200">
                Level {progress.stage.level} · {progress.stage.name}
              </p>
              {progress.nextStage && (
                <p className="text-xs text-slate-600">
                  {progress.nextStage.activitiesNeeded} more {progress.nextStage.activitiesNeeded === 1 ? 'activity' : 'activities'} to reach {progress.nextStage.name}
                </p>
              )}
            </section>
            <section className="toon-panel p-5" aria-labelledby="badges-title">
              <h2 id="badges-title" className="mb-3 flex items-center gap-2 text-lg font-bold">
                <Sparkles className="size-5" aria-hidden="true" /> Badges
              </h2>
              <BadgeGrid achievements={learning.achievements} />
              {learning.nextAchievement && (
                <p className="mt-3 text-xs text-slate-600">
                  Next: <span className="font-semibold text-ink">{learning.nextAchievement.name}</span> · {learning.nextAchievement.description}
                </p>
              )}
            </section>
            {/* The demo reset, with a second step so one click does not throw progress away. */}
            <section className="card self-start p-4" aria-label="Demo tools">
              {confirmReset ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-medium">Go back to the starting progress of this course? This is for the demo only.</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" isLoading={resetMutation.isPending} loadingText="Resetting..." onClick={() => resetMutation.mutate()}>
                      Yes, reset
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setConfirmReset(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button size="sm" variant="ghost" leftIcon={RotateCcw} onClick={() => setConfirmReset(true)}>
                  Reset demo progress
                </Button>
              )}
            </section>
          </aside>
        ) : (
          <aside className="toon-panel flex flex-col items-center gap-3 p-5 text-center" aria-label="Enrollment">
            <span className="grid size-14 place-items-center rounded-2xl border-[3px] border-ink bg-slate-200" aria-hidden="true">
              <Lock className="size-6" />
            </span>
            <p className="font-display text-lg font-bold">Behind the gate</p>
            <p className="text-sm text-slate-600">Courses open when your manager or an admin assigns them. Your progress then shows here.</p>
          </aside>
        )}
      </div>

      {/* The chapters as locations of the island. The large row gap leaves room for each location sign that sticks out above its panel. */}
      <section className="mt-10" aria-labelledby="chapters-title">
        <h2 id="chapters-title" className="mb-8 text-2xl font-bold">
          Locations on this island
        </h2>
        <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-2 xl:grid-cols-3">
          {chapters.map((chapter) => (
            <ChapterLocation key={chapter.id} chapter={chapter} onOpen={canLearn ? openActivity : null} />
          ))}
        </div>
      </section>

      {/* The activity dialog (enrolled learners only). */}
      {canLearn && <ActivityModal activityId={activityId} onCompleted={handleCompleted} onClose={closeActivity} />}
    </div>
  );
}
