// useState remembers the selected course, the eat animation and the screen reader message.
import { useState } from 'react';
// Link changes the URL without a reload; useSearchParams reads and changes "?track=..." in the URL.
import { Link, useSearchParams } from 'react-router';
// useQuery loads data, useMutation changes it, useQueryClient reaches the cache.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// react-hot-toast shows small pop-up messages.
import toast from 'react-hot-toast';
// Icons: back arrow, compass (explore), play and map.
import { ArrowLeft, Compass, Map as MapIcon, Play } from 'lucide-react';
// The quest parts.
import CourseMap from '@/components/path/CourseMap';
import GameHud from '@/components/path/GameHud';
import LevelStrip from '@/components/path/LevelStrip';
import QuestPanel from '@/components/path/QuestPanel';
import TrackExplorer from '@/components/path/TrackExplorer';
// The icon of each track.
import { trackIcon } from '@/components/path/trackIcons';
// The 3D pathway (the same one as the dashboard and the course pages) and the title sign.
import CoursePathway from '@/components/pathway/CoursePathway';
import WorldSignboard from '@/components/world/WorldSignboard';
// UI kit parts.
import { Alert, Button, EmptyState, Spinner, buttonClasses } from '@/components/ui';
// The login session (the user id keeps each person's celebrations apart).
import { useAuth } from '@/hooks/useAuth';
// Fly the world camera to the career quest island.
import useWorldStation from '@/hooks/useWorldStation';
// true when the user asked the system for less motion.
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The learning path API (mock).
import { completeCourse, getCareerTracks, getLearningPath, startTrack } from '@/services/learningPathService';

/**
 * /path               the learner's own career quest (or "choose your path" if none yet)
 * /path?track=trk_x   any career track, in preview unless it is the learner's own
 *
 * The learning path is drawn as the 3D pathway: each course is a checkpoint in the order the
 * role needs, and the cartoon snake eats the checkpoint's apple after the service saves the
 * course as finished (never before).
 */

/** A path course as a pathway checkpoint. Later courses show as markers ahead of the snake. */
function toCheckpoint(course, onSelect) {
  // The service status: completed, current or locked (waits for the course before it).
  const status = course.status === 'locked' ? 'upcoming' : course.status;
  return { id: course.id, title: course.title, subtitle: `${course.stageLabel} · ${course.hours} h`, status, onSelect: () => onSelect(course.id) };
}

export default function LearningPathPage() {
  useWorldStation('path');
  const { user } = useAuth();
  // The "?track=" part of the URL. null on plain /path.
  const [searchParams] = useSearchParams();
  const trackParam = searchParams.get('track');
  // The TanStack Query cache, to put new path data in after a change.
  const queryClient = useQueryClient();
  // true when less motion is asked for.
  const reduceMotion = usePrefersReducedMotion();

  // The course open in the quest card. null means "the next course".
  const [selectedId, setSelectedId] = useState(null);
  // true while the snake eats and grows on the pathway (the complete button waits for it).
  const [isEating, setIsEating] = useState(false);
  // The text the live region reads to screen readers after a course is done.
  const [announcement, setAnnouncement] = useState('');

  // The path on the board: the learner's own, or the one in the URL.
  const pathQuery = useQuery({
    queryKey: queryKeys.learningPath(trackParam),
    queryFn: () => getLearningPath(trackParam ?? undefined),
  });
  // Every track, for the explorer.
  const tracksQuery = useQuery({ queryKey: queryKeys.careerTracks, queryFn: getCareerTracks });

  /** Put a new version of the learner's own path in the cache, under both of its keys. */
  function saveOwnPath(path) {
    queryClient.setQueryData(queryKeys.learningPath(null), path);
    queryClient.setQueryData(queryKeys.learningPath(path.track.id), path);
  }

  // Finish the next course (mock POST .../courses/:id/complete).
  const completeMutation = useMutation({
    mutationFn: (course) => completeCourse(course.id),
    onSuccess: (path, course) => {
      // Show the new state. The board sees the higher count and plays the eat animation.
      saveOwnPath(path);
      // The next course, for the screen reader message.
      const next = path.courses.find((candidate) => candidate.id === path.progress.currentCourseId);
      setAnnouncement(
        next
          ? `${course.title} completed. You earned ${course.xp} XP. Next quest: ${next.title}.`
          : `${course.title} completed. You finished the whole path.`,
      );
      // The whole path is done: a toast to celebrate.
      if (path.progress.isFinished) toast.success(`Path complete. You are now a ${path.track.name}!`);
      // With less motion there is no animation, so open the next course at once.
      if (reduceMotion) setSelectedId(null);
    },
    // Show the API error message, for example "Courses open in order".
    onError: (error) => toast.error(error.message),
  });

  // Start a path (mock POST /api/users/me/learning-path).
  const startMutation = useMutation({
    mutationFn: (trackId) => startTrack(trackId),
    onSuccess: (path) => {
      // Save the new path and tell the explorer that the learner now has a track.
      saveOwnPath(path);
      queryClient.invalidateQueries({ queryKey: queryKeys.careerTracks });
      toast.success(`Your ${path.track.name} quest has started. Eat the first apple!`);
    },
    onError: (error) => toast.error(error.message),
  });

  // The game button: open the course in the card, then save it as finished.
  function handleComplete(course) {
    setSelectedId(course.id);
    completeMutation.mutate(course);
  }

  // The pathway calls this when the eat animation starts and ends.
  function handleEatingChange(eating) {
    setIsEating(eating);
    // After the bite, open the next course in the quest card.
    if (!eating) setSelectedId(null);
  }

  // The loaded path, or undefined while loading.
  const path = pathQuery.data;
  // The loaded track list, or undefined.
  const catalogue = tracksQuery.data;

  // The explorer, used both on its own and under the board.
  const explorer = catalogue ? (
    <TrackExplorer
      categories={catalogue.categories}
      tracks={catalogue.tracks}
      myTrackId={catalogue.myTrackId}
      activeTrackId={path?.track?.id ?? null}
    />
  ) : (
    <Spinner label="Loading career paths" />
  );

  // The page floats over the 3D world (no page background of its own).
  return (
    <div className="world-page">
      {/* The browser tab text. React 19 moves <title> into the page head. */}
      <title>{path?.track ? `${path.track.name} quest | SkillForge` : 'Career quest | SkillForge'}</title>

      <div className="container-page py-8 sm:py-12">
        {/* Loading: a spinner in a box of the same height as the board, so nothing jumps later. */}
        {pathQuery.isPending && (
          <div className="grid min-h-[60vh] place-items-center">
            <Spinner label="Loading your quest" />
          </div>
        )}

        {/* Error: a missing track gets a link back, other errors an alert. */}
        {pathQuery.isError &&
          (pathQuery.error.status === 404 ? (
            <EmptyState
              icon={MapIcon}
              headingLevel={1}
              title="This path does not exist"
              description="The link may be old. Choose a path from the list."
              action={
                <Link to="/path" className={buttonClasses()}>
                  Go to my quest
                </Link>
              }
            />
          ) : (
            <Alert variant="error" title="Your quest could not be loaded">
              {pathQuery.error.message}
            </Alert>
          ))}

        {/* No path started yet: welcome text and the explorer to pick one. */}
        {path && !path.track && (
          <>
            <WorldSignboard
              icon={MapIcon}
              eyebrow="Career quest"
              title="Choose your role and start your quest"
              description="Every role has its own path of courses, from your first day to project ready. Each course is a checkpoint: finish it and the snake eats its apple."
            />
            <div className="toon-panel mt-6 p-5">{explorer}</div>
          </>
        )}

        {/* A path to show: the game. */}
        {path?.track && (
          <>
            {/* The title sign: track icon, name, start title and the path actions. */}
            <WorldSignboard
              icon={trackIcon(path.track.icon)}
              eyebrow={`Career quest · ${path.track.categoryLabel}${path.isOwnTrack ? '' : ' · Preview'}`}
              title={path.track.name}
              description={`From ${path.track.startTitle} to ${path.track.name} · ${path.track.courseCount} courses · ${path.track.totalHours} hours`}
              actions={
                <>
                  {/* Start this path (no path yet), or go back to the learner's own path. */}
                  {!path.isOwnTrack && path.permissions.canStart && (
                    <Button
                      variant="game"
                      leftIcon={Play}
                      isLoading={startMutation.isPending}
                      loadingText="Starting"
                      onClick={() => startMutation.mutate(path.track.id)}
                    >
                      Start this path
                    </Button>
                  )}
                  {!path.isOwnTrack && path.enrolledTrackId && (
                    <Link to="/path" className={buttonClasses({ variant: 'outline' })}>
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      Back to my quest
                    </Link>
                  )}
                  <a href="#explore" className={buttonClasses({ variant: 'outline' })}>
                    <Compass className="size-4" aria-hidden="true" />
                    Explore other roles
                  </a>
                </>
              }
            />

            {/* The stats and the level strip. */}
            <div className="mt-6">
              <GameHud progress={path.progress} stages={path.stages} reduceMotion={reduceMotion} />
            </div>
            <div className="mt-4">
              <LevelStrip stages={path.stages} currentStageId={path.progress.currentStage} />
            </div>

            {/* The board and the quest card: side by side from 1024px, stacked on smaller screens. */}
            {(() => {
              // The course in the quest card: the one the learner picked, else the next one, else the last.
              const selectedCourse =
                path.courses.find((course) => course.id === selectedId) ??
                path.courses.find((course) => course.id === path.progress.currentCourseId) ??
                path.courses[path.courses.length - 1];
              return (
                <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
                  {/* The 3D pathway on its own island. key: a new track gets a new pathway. */}
                  <div className="toon-panel overflow-hidden bg-sky-100/90 lg:col-span-2">
                    <CoursePathway
                      key={path.track.id}
                      checkpoints={path.courses.map((course) => toCheckpoint(course, setSelectedId))}
                      storageKey={`${user?.id}.path.${path.track.id}`}
                      onEatingChange={handleEatingChange}
                      label={`Career path: ${path.progress.completedCount} of ${path.progress.totalCount} courses finished. The course map below has the same information.`}
                    />
                  </div>
                  {/* The quest card. It stays in view while the page scrolls on large screens. */}
                  <QuestPanel
                    className="lg:sticky lg:top-24"
                    course={selectedCourse}
                    courses={path.courses}
                    track={path.track}
                    progress={path.progress}
                    canComplete={path.permissions.canComplete}
                    isPreview={!path.isOwnTrack}
                    isCompleting={completeMutation.isPending}
                    isEating={isEating}
                    onComplete={handleComplete}
                    announcement={announcement}
                  />
                </div>
              );
            })()}

            {/* The course map: the full order as a list, for keyboard and screen reader users and a quick overview. */}
            <section aria-labelledby="map-heading" className="clay mt-8 p-5 sm:p-6">
              <h2 id="map-heading" className="flex items-center gap-2 text-xl font-bold">
                <MapIcon className="size-5" aria-hidden="true" />
                Course map
              </h2>
              <p className="mt-1 text-sm text-slate-600">The courses in the order you take them. Pick one to see it on the quest card.</p>
              <div className="mt-5">
                <CourseMap
                  courses={path.courses}
                  stages={path.stages}
                  selectedId={selectedId ?? path.progress.currentCourseId}
                  onSelect={setSelectedId}
                />
              </div>
            </section>

            {/* Every other role, to explore their paths. id="explore" is the target of the header link. */}
            <section id="explore" aria-labelledby="explore-heading" className="toon-panel mt-12 scroll-mt-28 p-5 sm:p-6">
              <h2 id="explore-heading" className="text-2xl font-bold">
                Explore every role
              </h2>
              <p className="mt-1 text-slate-600">
                See the path of any role in the company. Every path starts with the same onboarding level.
              </p>
              <div className="mt-6">{explorer}</div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
