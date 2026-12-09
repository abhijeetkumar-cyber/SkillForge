// The activity kinds, statuses, XP and validation rules, and the learner levels.
import {
  ACTIVITY_STATUS,
  ACTIVITY_TYPES,
  ACTIVITY_XP,
  ASSIGNMENT_MIN_CHARACTERS,
  GAME_STAGES,
  MIN_READING_SECONDS,
  PERFECT_QUIZ_BONUS_XP,
  QUIZ_PASS_PERCENT,
  VIDEO_WATCH_RATIO,
} from '@/constants/learning';
// The chapters and activities, the courses and the users.
import { courseActivities, courseChapters } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The progress "database".
import {
  activitiesOf,
  addCompletion,
  completionsOf,
  findEnrollment,
  recordStart,
  resetPair,
  startOf,
} from '@/services/activityProgressStore';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';

/*
 * Mock of the course learning API (Phase 2: Express + Prisma):
 *   GET  /api/courses/:courseId/learning        getCourseLearning(courseId)
 *   POST /api/activities/:activityId/open       openActivity(activityId)
 *   POST /api/activities/:activityId/complete   completeActivity(activityId, evidence)
 *   POST /api/courses/:courseId/progress/reset  resetCourseProgress(courseId)   (demo only)
 *
 * The rule that matters: the interface never gives credit. Clicking a checkpoint only opens
 * the activity, and no animation marks work as done. Credit comes from completeActivity(),
 * which checks the evidence here, on the "server": reading time, watch time, quiz answers
 * against a key the browser never gets, and a real written answer.
 */

// Small grace for timer rounding between the browser and the "server" (milliseconds).
const TIMER_TOLERANCE_MS = 400;

// The badges. "test" gets the completed rows (in order) and the course facts and says if the badge is earned.
const ACHIEVEMENTS = [
  { id: 'first-bite', name: 'First bite', description: 'Complete your first activity.', icon: 'apple', test: (rows) => rows.length >= 1 },
  { id: 'builder', name: 'Hands-on builder', description: 'Submit an assignment.', icon: 'hammer', test: (rows, facts) => rows.some((row) => facts.typeOf(row.activityId) === ACTIVITY_TYPES.ASSIGNMENT) },
  { id: 'chapter-champion', name: 'Chapter champion', description: 'Finish every activity of one chapter.', icon: 'book', test: (rows, facts) => facts.chapters.some((chapter) => chapter.activityIds.every((id) => rows.some((row) => row.activityId === id))) },
  { id: 'quiz-ace', name: 'Quiz ace', description: 'Score 100% on a quiz.', icon: 'target', test: (rows) => rows.some((row) => row.score === 100) },
  { id: 'halfway', name: 'Halfway hero', description: 'Finish half of the course.', icon: 'flag', test: (rows, facts) => rows.length * 2 >= facts.total },
  { id: 'course-master', name: 'Course master', description: 'Finish every activity of the course.', icon: 'trophy', test: (rows, facts) => rows.length >= facts.total },
];

/** The course with this id, or a 404 error. */
function findCourse(courseId) {
  const course = courses.find((candidate) => candidate.id === courseId);
  if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
  return course;
}

/** The enrollment of the user in the course, or a 403 error: only enrolled people take a course. */
function requireEnrollment(user, courseId) {
  const enrollment = findEnrollment(user.id, courseId);
  if (!enrollment) {
    throw new ApiError({ status: 403, code: 'NOT_ENROLLED', message: 'You are not enrolled in this course.' });
  }
  return enrollment;
}

/** The learner level for a completion percent: the highest stage whose start is reached. */
function stageFor(percent) {
  return [...GAME_STAGES].reverse().find((stage) => percent >= stage.fromPercent);
}

/** The badges of a person in a course, each with "earned" and the date it was earned. */
function achievementsFor(rows, facts) {
  return ACHIEVEMENTS.map((badge) => {
    // Replay the rows in order: the badge was earned at the first row that makes the test true.
    let earnedAt = null;
    for (let count = 1; count <= rows.length && !earnedAt; count += 1) {
      if (badge.test(rows.slice(0, count), facts)) earnedAt = rows[count - 1].completedAt;
    }
    return { id: badge.id, name: badge.name, description: badge.description, icon: badge.icon, earned: Boolean(earnedAt), earnedAt };
  });
}

/** The full learning state of a person in a course, as GET /api/courses/:id/learning sends it. */
function buildLearning(user, course, enrollment) {
  // The activities in order, and the completed rows.
  const activities = activitiesOf(course.id);
  const rows = completionsOf(user.id, course.id);
  const rowsById = new Map(rows.map((row) => [row.activityId, row]));
  // The first activity that is not done is the current objective.
  const current = activities.find((activity) => !rowsById.has(activity.id)) ?? null;

  // The chapters with their activities and statuses (no lesson text or quiz answers here).
  const chapters = courseChapters
    .filter((chapter) => chapter.courseId === course.id)
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      order: chapter.order,
      activities: activities
        .filter((activity) => activity.chapterId === chapter.id)
        .map((activity) => {
          const row = rowsById.get(activity.id);
          let status = ACTIVITY_STATUS.LOCKED;
          if (row) status = ACTIVITY_STATUS.COMPLETED;
          else if (activity.id === current?.id) status = ACTIVITY_STATUS.CURRENT;
          return {
            id: activity.id,
            chapterId: chapter.id,
            order: activity.order,
            type: activity.type,
            title: activity.title,
            minutes: activity.minutes,
            xp: ACTIVITY_XP[activity.type],
            status,
            completedAt: row?.completedAt ?? null,
            score: row?.score ?? null,
          };
        }),
    }));

  // The numbers.
  const total = activities.length;
  const done = rows.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const stage = stageFor(percent);
  const nextStage = GAME_STAGES.find((candidate) => candidate.level === stage.level + 1) ?? null;
  const isCompleted = done >= total;
  // When the course started and ended, for the completion time.
  const startedAt = enrollment.startedAt ?? rows[0]?.completedAt ?? null;
  const completedAt = isCompleted ? (enrollment.completedAt ?? rows[rows.length - 1]?.completedAt ?? null) : null;

  // The facts the badge tests need.
  const facts = {
    total,
    typeOf: (activityId) => activities.find((activity) => activity.id === activityId)?.type,
    chapters: chapters.map((chapter) => ({ activityIds: chapter.activities.map((activity) => activity.id) })),
  };
  const achievements = achievementsFor(rows, facts);

  // The trainer's name for the header.
  const trainer = users.find((candidate) => candidate.id === course.trainerId);
  return {
    course: { id: course.id, title: course.title, categoryId: course.categoryId, lessonCount: course.lessonCount, trainer: trainer ? { id: trainer.id, name: trainer.name } : null },
    trainee: { id: user.id, name: user.name, jobTitle: user.jobTitle, avatarUrl: user.avatarUrl },
    chapters,
    currentActivityId: current?.id ?? null,
    progress: {
      completedCount: done,
      totalCount: total,
      remainingCount: total - done,
      percent,
      xp: rows.reduce((sum, row) => sum + row.xp, 0),
      // The most XP the course can give: every activity, plus the bonus for each perfect quiz.
      totalXp: activities.reduce(
        (sum, activity) => sum + ACTIVITY_XP[activity.type] + (activity.type === ACTIVITY_TYPES.QUIZ ? PERFECT_QUIZ_BONUS_XP : 0),
        0,
      ),
      stage,
      nextStage: nextStage
        ? { ...nextStage, activitiesNeeded: Math.max(0, Math.ceil((total * nextStage.fromPercent) / 100) - done) }
        : null,
      isCompleted,
      startedAt,
      completedAt,
      durationMs: startedAt && completedAt ? new Date(completedAt) - new Date(startedAt) : null,
    },
    achievements,
    nextAchievement: achievements.find((badge) => !badge.earned) ?? null,
  };
}

/** Find an activity by id, or a 404 error. */
function findActivity(activityId) {
  const activity = courseActivities.find((candidate) => candidate.id === activityId);
  if (!activity) throw new ApiError({ status: 404, code: 'ACTIVITY_NOT_FOUND', message: 'This activity does not exist.' });
  return activity;
}

/** The status of one activity for a user: completed, current or locked. */
function statusOf(user, activity) {
  const rows = completionsOf(user.id, activity.courseId);
  if (rows.some((row) => row.activityId === activity.id)) return ACTIVITY_STATUS.COMPLETED;
  const current = activitiesOf(activity.courseId).find((candidate) => !rows.some((row) => row.activityId === candidate.id));
  return current?.id === activity.id ? ACTIVITY_STATUS.CURRENT : ACTIVITY_STATUS.LOCKED;
}

/**
 * Mock GET /api/courses/:courseId/learning.
 * 200: the learning state (see buildLearning). 403 NOT_ENROLLED. 404 COURSE_NOT_FOUND.
 */
export async function getCourseLearning(courseId) {
  const user = requireRequestUser();
  await wait(400);
  const course = findCourse(courseId);
  const enrollment = requireEnrollment(user, courseId);
  return buildLearning(user, course, enrollment);
}

/**
 * Mock POST /api/activities/:activityId/open: start (or review) an activity.
 * It saves the start time on the "server" and sends the activity body.
 * Quiz questions come without their answers.
 * 200: { activity, rules, startedAt, status }. 409 ACTIVITY_LOCKED.
 */
export async function openActivity(activityId) {
  const user = requireRequestUser();
  await wait(250);
  const activity = findActivity(activityId);
  requireEnrollment(user, activity.courseId);
  const status = statusOf(user, activity);
  if (status === ACTIVITY_STATUS.LOCKED) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.' });
  }
  // Start the timer only for work still to do. A completed activity opens for review.
  const startedAt = status === ACTIVITY_STATUS.CURRENT ? recordStart(user.id, activity.id) : null;
  return {
    status,
    startedAt,
    rules: {
      minReadingSeconds: MIN_READING_SECONDS,
      videoWatchRatio: VIDEO_WATCH_RATIO,
      quizPassPercent: QUIZ_PASS_PERCENT,
      assignmentMinCharacters: ASSIGNMENT_MIN_CHARACTERS,
    },
    activity: {
      id: activity.id,
      courseId: activity.courseId,
      type: activity.type,
      title: activity.title,
      minutes: activity.minutes,
      xp: ACTIVITY_XP[activity.type],
      content: activity.content ?? null,
      keyPoints: activity.keyPoints ?? null,
      durationSeconds: activity.durationSeconds ?? null,
      // The questions without answerIndex: the answer key stays on the "server".
      questions: activity.questions?.map((question) => ({ id: question.id, text: question.text, options: question.options })) ?? null,
      prompt: activity.prompt ?? null,
      checklist: activity.checklist ?? null,
    },
  };
}

/** Throw a 422 error for evidence that does not prove the work. */
function rejectEvidence(code, message, field = null) {
  throw new ApiError({ status: 422, code, message, field });
}

/**
 * Mock POST /api/activities/:activityId/complete { evidence }.
 * evidence by kind:
 *   lesson:      { reachedEnd: true }
 *   video:       { watchedSeconds }
 *   quiz:        { answers: { q1: 0, q2: 3, ... } }
 *   assignment:  { text }
 * 200: { passed, score, results, xpAwarded, learning, newAchievements, stageUp, courseCompleted }
 *      (a failed quiz gives passed: false and no credit)
 * 409: ACTIVITY_LOCKED, ALREADY_COMPLETED, NOT_STARTED.  422: the evidence is not enough.
 */
export async function completeActivity(activityId, evidence = {}) {
  const user = requireRequestUser();
  await wait(450);
  const activity = findActivity(activityId);
  const enrollment = requireEnrollment(user, activity.courseId);
  const course = findCourse(activity.courseId);

  // Only the current objective can be completed.
  const status = statusOf(user, activity);
  if (status === ACTIVITY_STATUS.COMPLETED) {
    throw new ApiError({ status: 409, code: 'ALREADY_COMPLETED', message: 'You already completed this activity.' });
  }
  if (status === ACTIVITY_STATUS.LOCKED) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.' });
  }
  // The activity must have been opened: the timer starts on the "server".
  const startedAt = startOf(user.id, activity.id);
  if (!startedAt) {
    throw new ApiError({ status: 409, code: 'NOT_STARTED', message: 'Open the activity before you complete it.' });
  }
  // How long it has been open, in milliseconds.
  const openMs = Date.now() - new Date(startedAt).getTime();

  // The score (quizzes only) and the per-question results.
  let score = null;
  let results = null;

  if (activity.type === ACTIVITY_TYPES.LESSON) {
    // A lesson: open long enough, and read to the end.
    if (openMs + TIMER_TOLERANCE_MS < MIN_READING_SECONDS * 1000) {
      rejectEvidence('READING_TOO_SHORT', `Read the lesson for at least ${MIN_READING_SECONDS} seconds.`);
    }
    if (evidence.reachedEnd !== true) rejectEvidence('READING_NOT_FINISHED', 'Scroll to the end of the lesson first.');
  } else if (activity.type === ACTIVITY_TYPES.VIDEO) {
    // A video: watched long enough, both by the player's count and by the "server" clock.
    const needed = activity.durationSeconds * VIDEO_WATCH_RATIO;
    if (!(Number(evidence.watchedSeconds) >= needed) || openMs + TIMER_TOLERANCE_MS < needed * 1000) {
      rejectEvidence('VIDEO_NOT_WATCHED', `Watch at least ${Math.round(VIDEO_WATCH_RATIO * 100)}% of the video.`);
    }
  } else if (activity.type === ACTIVITY_TYPES.QUIZ) {
    // A quiz: every question answered, then graded against the answer key.
    const answers = evidence.answers ?? {};
    const unanswered = activity.questions.find((question) => !Number.isInteger(answers[question.id]));
    if (unanswered) rejectEvidence('QUIZ_INCOMPLETE', 'Answer every question.', unanswered.id);
    results = activity.questions.map((question) => ({ questionId: question.id, correct: answers[question.id] === question.answerIndex }));
    score = Math.round((results.filter((result) => result.correct).length / results.length) * 100);
    // Below the pass mark: no credit. The learner can try again.
    if (score < QUIZ_PASS_PERCENT) {
      return { passed: false, score, results, xpAwarded: 0, learning: null, newAchievements: [], stageUp: null, courseCompleted: false };
    }
  } else if (activity.type === ACTIVITY_TYPES.ASSIGNMENT) {
    // An assignment: a real answer. Long enough, enough words, and not one character repeated.
    const text = String(evidence.text ?? '').trim();
    const words = text.split(/\s+/).filter(Boolean);
    if (text.length < ASSIGNMENT_MIN_CHARACTERS) {
      rejectEvidence('ANSWER_TOO_SHORT', `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.`, 'text');
    }
    if (words.length < 20 || new Set(text.toLowerCase().replace(/\s/g, '')).size < 10) {
      rejectEvidence('ANSWER_NOT_VALID', 'Write a real answer in full sentences.', 'text');
    }
  }

  // The state before, to find new badges and a stage change.
  const before = buildLearning(user, course, enrollment);
  // The XP: the activity XP, plus a bonus for a perfect quiz.
  const xpAwarded = ACTIVITY_XP[activity.type] + (score === 100 ? PERFECT_QUIZ_BONUS_XP : 0);
  // Save the completion. This also updates the enrollment (lesson count, dates, quiz score).
  addCompletion({ userId: user.id, courseId: course.id, activityId: activity.id, completedAt: new Date().toISOString(), score, xp: xpAwarded });
  // The state after.
  const learning = buildLearning(user, course, enrollment);
  const earnedBefore = new Set(before.achievements.filter((badge) => badge.earned).map((badge) => badge.id));

  return {
    passed: true,
    score,
    results,
    xpAwarded,
    learning,
    newAchievements: learning.achievements.filter((badge) => badge.earned && !earnedBefore.has(badge.id)),
    stageUp: learning.progress.stage.level > before.progress.stage.level ? learning.progress.stage : null,
    courseCompleted: learning.progress.isCompleted && !before.progress.isCompleted,
  };
}

/** Mock POST /api/courses/:courseId/progress/reset: demo only, go back to the starting progress. */
export async function resetCourseProgress(courseId) {
  const user = requireRequestUser();
  await wait(300);
  const course = findCourse(courseId);
  const enrollment = requireEnrollment(user, courseId);
  resetPair(user.id, courseId);
  return buildLearning(user, course, enrollment);
}
