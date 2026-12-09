// The activity kinds and their XP.
import { ACTIVITY_TYPES, ACTIVITY_XP } from '@/constants/learning';
// The activities of every course, and the mock tables the progress is linked to.
import { courseActivities } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { enrollments } from '@/data/enrollments';
// The localStorage tables.
import { loadTable, saveTable } from '@/lib/mockDb';

/*
 * The mock "activity_completions" and "activity_starts" tables, kept in localStorage so
 * progress stays after a refresh. Only the mock services use this file (it is the database
 * side). In Phase 2 these are PostgreSQL tables and the API writes to them.
 *
 * Old progress is reused: an enrollment that says "7 of 12 lessons done" becomes the first
 * 7 activities of that course, done ("seeded") the first time the course is read.
 */

// The table names in localStorage.
const COMPLETIONS = 'activityCompletions';
const STARTS = 'activityStarts';
const SEEDS = 'activitySeeds';

// The rows: { userId, courseId, activityId, completedAt, score, xp }.
const completions = loadTable(COMPLETIONS, []);
// When each person opened each activity: { userId, activityId, startedAt }. The service uses it
// to check reading and watching time on the "server" side.
const starts = loadTable(STARTS, []);
// "userId:courseId" -> the lesson count the enrollment had before seeding, so a demo reset can go back.
const seeds = loadTable(SEEDS, {});

/** The activities of a course in order. */
export function activitiesOf(courseId) {
  return courseActivities.filter((activity) => activity.courseId === courseId).sort((a, b) => a.order - b.order);
}

/** The enrollment row of a person in a course, or undefined. */
export function findEnrollment(userId, courseId) {
  return enrollments.find((row) => row.userId === userId && row.courseId === courseId);
}

/** The key of a person + course pair. */
const pairKey = (userId, courseId) => `${userId}:${courseId}`;

/**
 * Turn an enrollment's old "lessons done" count into completed activity rows, once.
 * The first N activities become done, dated on the enrollment's last activity day.
 */
function seedFromEnrollment(userId, courseId) {
  // Already seeded: nothing to do.
  const key = pairKey(userId, courseId);
  if (key in seeds) return;
  // The enrollment. No enrollment means nothing to seed.
  const enrollment = findEnrollment(userId, courseId);
  if (!enrollment) return;
  // Remember the old count (for the demo reset), then add one row per done activity.
  seeds[key] = enrollment.completedLessonCount;
  const date = enrollment.completedAt ?? enrollment.lastActivityAt ?? new Date().toISOString();
  for (const activity of activitiesOf(courseId).slice(0, enrollment.completedLessonCount)) {
    // Old quizzes take the enrollment's quiz score, or 80 when it has none.
    const score = activity.type === ACTIVITY_TYPES.QUIZ ? (enrollment.quizScore ?? 80) : null;
    completions.push({ userId, courseId, activityId: activity.id, completedAt: date, score, xp: ACTIVITY_XP[activity.type] });
  }
  // Save both tables.
  saveTable(SEEDS, seeds);
  saveTable(COMPLETIONS, completions);
}

/** The completed rows of a person in a course, oldest first. Seeds them on first use. */
export function completionsOf(userId, courseId) {
  seedFromEnrollment(userId, courseId);
  return completions
    .filter((row) => row.userId === userId && row.courseId === courseId)
    .sort((a, b) => a.completedAt.localeCompare(b.completedAt));
}

/** Every completed row of a person, in all their enrolled courses, newest first. Seeds each course on first use. */
export function allCompletionsOf(userId) {
  // The courses the person is enrolled in.
  const courseIds = enrollments.filter((row) => row.userId === userId).map((row) => row.courseId);
  // flatMap joins the rows of each course into one list; then the newest first.
  return courseIds.flatMap((courseId) => completionsOf(userId, courseId)).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

/** Save one completed activity and update the enrollment to match. */
export function addCompletion(row) {
  completions.push(row);
  saveTable(COMPLETIONS, completions);
  syncEnrollment(row.userId, row.courseId);
}

/** Remember that a person opened an activity now. The first open counts, so a reload does not reset the timer. */
export function recordStart(userId, activityId) {
  const existing = starts.find((row) => row.userId === userId && row.activityId === activityId);
  if (existing) return existing.startedAt;
  const startedAt = new Date().toISOString();
  starts.push({ userId, activityId, startedAt });
  saveTable(STARTS, starts);
  return startedAt;
}

/** When a person opened an activity, or null. */
export function startOf(userId, activityId) {
  return starts.find((row) => row.userId === userId && row.activityId === activityId)?.startedAt ?? null;
}

/**
 * Make the enrollment row agree with the completed activities: the lesson count, the dates and
 * the quiz score. The profile page reads enrollments, so it shows activity progress too.
 */
function syncEnrollment(userId, courseId) {
  // The enrollment and the course. Stop if either is missing.
  const enrollment = findEnrollment(userId, courseId);
  const course = courses.find((candidate) => candidate.id === courseId);
  if (!enrollment || !course) return;
  // The completed rows of this pair (without seeding again).
  const rows = completions.filter((row) => row.userId === userId && row.courseId === courseId);
  if (rows.length === 0) return;
  // The newest completion date.
  const latest = rows.reduce((max, row) => (row.completedAt > max ? row.completedAt : max), rows[0].completedAt);
  // The count and dates.
  enrollment.completedLessonCount = Math.min(rows.length, course.lessonCount);
  enrollment.lastActivityAt = latest;
  enrollment.startedAt ??= rows[0].completedAt;
  // Every activity done: the course is completed, with the average quiz score.
  if (rows.length >= course.lessonCount) {
    enrollment.completedAt ??= latest;
    const scores = rows.map((row) => row.score).filter((score) => score !== null);
    if (scores.length > 0) enrollment.quizScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
  }
}

/** Demo only: remove a person's activity progress in a course and go back to the seeded state. */
export function resetPair(userId, courseId) {
  const key = pairKey(userId, courseId);
  // The ids of this course's activities, to clear their start times.
  const activityIds = new Set(activitiesOf(courseId).map((activity) => activity.id));
  // Remove the rows in place, so other modules keep the same arrays.
  for (let index = completions.length - 1; index >= 0; index -= 1) {
    if (completions[index].userId === userId && completions[index].courseId === courseId) completions.splice(index, 1);
  }
  for (let index = starts.length - 1; index >= 0; index -= 1) {
    if (starts[index].userId === userId && activityIds.has(starts[index].activityId)) starts.splice(index, 1);
  }
  // Put the enrollment back to its old count, then seed again from it.
  const enrollment = findEnrollment(userId, courseId);
  if (enrollment && key in seeds) {
    enrollment.completedLessonCount = seeds[key];
    if (seeds[key] < (courses.find((course) => course.id === courseId)?.lessonCount ?? 0)) enrollment.completedAt = null;
  }
  delete seeds[key];
  saveTable(STARTS, starts);
  saveTable(SEEDS, seeds);
  saveTable(COMPLETIONS, completions);
  seedFromEnrollment(userId, courseId);
}

/**
 * Apply the saved progress to the enrollment rows when the app starts, so the profile page
 * shows activity progress after a refresh, even before the course page is opened.
 */
export function applySavedProgress() {
  // Every person + course pair that has saved rows.
  const pairs = new Set(completions.map((row) => pairKey(row.userId, row.courseId)));
  for (const key of pairs) {
    const [userId, courseId] = key.split(':');
    syncEnrollment(userId, courseId);
  }
}

// Run once when this module first loads.
applySavedProgress();
