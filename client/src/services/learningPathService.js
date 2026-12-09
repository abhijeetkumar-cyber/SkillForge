// Level, group and status values, their labels, and the XP rate.
import {
  PATH_COURSE_STATUS,
  PATH_STAGE_LABELS,
  PATH_STAGE_ORDER,
  TRACK_CATEGORY_LABELS,
  XP_PER_HOUR,
} from '@/constants/learningPaths';
// The mock tables: tracks, the shared onboarding courses, the course catalogue and the progress rows.
import { careerTracks, ONBOARDING_COURSE_IDS } from '@/data/careerTracks';
import { pathCourses } from '@/data/pathCourses';
import { pathProgress } from '@/data/pathProgress';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The error every service throws, with the same fields as the API's JSON error.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';

/*
 * Mock of the learning path API (Phase 2: Express + Prisma):
 *   GET  /api/career-tracks                               getCareerTracks()
 *   GET  /api/users/me/learning-path?trackId=...          getLearningPath(trackId)
 *   POST /api/users/me/learning-path        { trackId }   startTrack(trackId)
 *   POST /api/users/me/learning-path/courses/:id/complete completeCourse(courseId)
 * The rules live here, like on the server: courses are finished in order, one at a time.
 */

// A Map from course id to course row, so lookups do not search the whole array.
const COURSES_BY_ID = new Map(pathCourses.map((course) => [course.id, course]));

/** The track row with this id, or a 404 error. */
function findTrack(trackId) {
  // Look for the track.
  const track = careerTracks.find((candidate) => candidate.id === trackId);
  // No such track: the same error the API would send.
  if (!track) {
    throw new ApiError({ status: 404, code: 'TRACK_NOT_FOUND', message: 'This learning path does not exist.' });
  }
  return track;
}

/** The course ids of a track in the order the learner takes them, each with its level. */
function orderedCourseRefs(track) {
  // Level 1 is the shared onboarding list.
  const refs = ONBOARDING_COURSE_IDS.map((courseId) => ({ courseId, stage: PATH_STAGE_ORDER[0] }));
  // Levels 2 to 5 come from the track, level by level in the fixed order.
  for (const stage of PATH_STAGE_ORDER.slice(1)) {
    // "?? []" lets a track leave a level out.
    for (const courseId of track.stages[stage] ?? []) refs.push({ courseId, stage });
  }
  return refs;
}

/** The short form of a track that the path explorer lists. */
function toTrackSummary(track) {
  // The courses of the track, to count them and add up their hours.
  const refs = orderedCourseRefs(track);
  // Add the hours of every course.
  const totalHours = refs.reduce((sum, ref) => sum + COURSES_BY_ID.get(ref.courseId).hours, 0);
  return {
    id: track.id,
    name: track.name,
    startTitle: track.startTitle,
    categoryId: track.categoryId,
    categoryLabel: TRACK_CATEGORY_LABELS[track.categoryId],
    icon: track.icon,
    summary: track.summary,
    courseCount: refs.length,
    totalHours,
  };
}

/** The progress row of a user, or undefined when they have not started a path. */
function findProgress(userId) {
  return pathProgress.find((row) => row.userId === userId);
}

/**
 * The full learning path of a track for one user, as the API sends it.
 * progressRow is the user's row when this is their own track, else null (preview).
 */
function buildPath(track, progressRow, enrolledTrackId) {
  // The finished course ids, or none in preview.
  const completedIds = new Set(progressRow?.completedCourseIds ?? []);
  // The course refs in order.
  const refs = orderedCourseRefs(track);
  // How many courses from the start are finished. Counting stops at the first open course,
  // so the order rule holds even if the data had a gap.
  let completedCount = 0;
  while (completedCount < refs.length && completedIds.has(refs[completedCount].courseId)) completedCount += 1;

  // Make one full course object per ref, with its place, XP and status.
  const courses = refs.map((ref, index) => {
    // The catalogue row of this course.
    const course = COURSES_BY_ID.get(ref.courseId);
    // Before completedCount: done. At completedCount: the next apple. After: locked.
    let status = PATH_COURSE_STATUS.LOCKED;
    if (index < completedCount) status = PATH_COURSE_STATUS.COMPLETED;
    else if (index === completedCount) status = PATH_COURSE_STATUS.CURRENT;
    return {
      id: course.id,
      title: course.title,
      summary: course.summary,
      hours: course.hours,
      xp: course.hours * XP_PER_HOUR,
      stage: ref.stage,
      stageLabel: PATH_STAGE_LABELS[ref.stage],
      order: index + 1,
      status,
    };
  });

  // One object per level, with its course counts, for the level strip of the game.
  const stages = PATH_STAGE_ORDER.map((stage, index) => {
    // The courses of this level.
    const stageCourses = courses.filter((course) => course.stage === stage);
    return {
      id: stage,
      label: PATH_STAGE_LABELS[stage],
      level: index + 1,
      courseCount: stageCourses.length,
      completedCount: stageCourses.filter((course) => course.status === PATH_COURSE_STATUS.COMPLETED).length,
    };
  });

  // The next course, or undefined when every course is done.
  const currentCourse = courses[completedCount];
  // XP earned so far and XP of the whole path.
  const xp = courses.slice(0, completedCount).reduce((sum, course) => sum + course.xp, 0);
  const totalXp = courses.reduce((sum, course) => sum + course.xp, 0);
  // Hours still to go.
  const hoursLeft = courses.slice(completedCount).reduce((sum, course) => sum + course.hours, 0);
  // true when this track is the user's own track.
  const isOwnTrack = Boolean(progressRow);
  // true when every course is done.
  const isFinished = completedCount === courses.length;

  return {
    track: toTrackSummary(track),
    courses,
    stages,
    progress: {
      completedCount,
      totalCount: courses.length,
      percent: Math.round((completedCount / courses.length) * 100),
      xp,
      totalXp,
      hoursLeft,
      currentCourseId: currentCourse?.id ?? null,
      currentStage: currentCourse?.stage ?? null,
      isFinished,
    },
    isOwnTrack,
    enrolledTrackId,
    // What the user may do here. The page shows buttons from these flags, never its own rules.
    permissions: {
      canComplete: isOwnTrack && !isFinished,
      canStart: !enrolledTrackId,
    },
  };
}

/**
 * Mock GET /api/career-tracks: every track in short form, the role groups,
 * and the id of the user's own track (or null).
 */
export async function getCareerTracks() {
  // A login is needed.
  const user = requireRequestUser();
  // Imitate network time.
  await wait(300);
  return {
    categories: Object.entries(TRACK_CATEGORY_LABELS).map(([id, label]) => ({ id, label })),
    tracks: careerTracks.map(toTrackSummary),
    myTrackId: findProgress(user.id)?.trackId ?? null,
  };
}

/**
 * Mock GET /api/users/me/learning-path?trackId=...
 * No trackId: the user's own path, or { track: null } when they have not started one.
 * A trackId of another track: that path in preview (nothing finished, no actions).
 */
export async function getLearningPath(trackId) {
  // A login is needed.
  const user = requireRequestUser();
  // Imitate network time.
  await wait(350);
  // The user's progress row, if any.
  const progressRow = findProgress(user.id);
  // The track to show: the one asked for, else the user's own.
  const targetId = trackId ?? progressRow?.trackId;
  // No track asked for and none started: the page shows the path explorer.
  if (!targetId) return { track: null, enrolledTrackId: null };
  // Find the track (404 if it does not exist).
  const track = findTrack(targetId);
  // Pass the progress row only when this is the user's own track.
  const ownRow = progressRow?.trackId === track.id ? progressRow : null;
  return buildPath(track, ownRow, progressRow?.trackId ?? null);
}

/** Mock POST /api/users/me/learning-path { trackId }: start a path. One path per person. */
export async function startTrack(trackId) {
  // A login is needed.
  const user = requireRequestUser();
  // Imitate network time.
  await wait(450);
  // Find the track (404 if it does not exist).
  const track = findTrack(trackId);
  // A person follows one path. Changing it is an HR or manager decision.
  if (findProgress(user.id)) {
    throw new ApiError({
      status: 409,
      code: 'PATH_ALREADY_STARTED',
      message: 'You already follow a learning path. Ask your manager or HR to change it.',
    });
  }
  // Save the new row, with nothing finished yet.
  const row = { userId: user.id, trackId: track.id, completedCourseIds: [], startedAt: new Date().toISOString() };
  pathProgress.push(row);
  // Send back the new path, like a 201 response with the created resource.
  return buildPath(track, row, track.id);
}

/**
 * Mock POST /api/users/me/learning-path/courses/:courseId/complete.
 * Only the current course (the next apple) can be finished.
 */
export async function completeCourse(courseId) {
  // A login is needed.
  const user = requireRequestUser();
  // Imitate network time.
  await wait(500);
  // The user's row. Without one there is nothing to complete.
  const row = findProgress(user.id);
  if (!row) {
    throw new ApiError({ status: 404, code: 'NO_PATH', message: 'Start a learning path first.' });
  }
  // The track and the path as it is now.
  const track = findTrack(row.trackId);
  const before = buildPath(track, row, row.trackId);
  // Every course is already done.
  if (before.progress.isFinished) {
    throw new ApiError({ status: 409, code: 'PATH_FINISHED', message: 'You finished every course of this path.' });
  }
  // The course must be the next one in the order.
  if (before.progress.currentCourseId !== courseId) {
    throw new ApiError({
      status: 409,
      code: 'COURSE_LOCKED',
      message: 'Finish the courses before this one first. Courses open in order.',
    });
  }
  // Save the finished course.
  row.completedCourseIds.push(courseId);
  // Send back the updated path.
  return buildPath(track, row, row.trackId);
}
