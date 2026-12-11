// The activity kinds, statuses, XP and validation rules, and the learner levels.
import {
  ACTIVITY_STATUS,
  ACTIVITY_TYPES,
  ASSESSMENT_TYPES,
  ACTIVITY_XP,
  ASSIGNMENT_MIN_CHARACTERS,
  GAME_STAGES,
  MIN_READING_SECONDS,
  PERFECT_QUIZ_BONUS_XP,
  QUIZ_PASS_PERCENT,
  REVIEWED_TYPES,
  VIDEO_WATCH_RATIO,
} from '@/constants/learning';
// The question kinds, review states and hand-in formats of the course builder.
import { COURSE_STATUS, QUESTION_KINDS, REVIEW_STATUS, SUBMISSION_FORMATS } from '@/constants/courses';
// The text of a course nobody assigned to the learner.
import { ASSIGN_REQUEST_TEXT } from '@/constants/training';
// The chapters and activities, the courses and the users.
import { courseActivities, courseChapters } from '@/data/courseActivities';
import { courses } from '@/data/courses';
// The enrollments (who has which course), for the file access rule.
import { enrollments } from '@/data/enrollments';
import { users } from '@/data/users';
// The handed-in work (an assignment's attempts are its hand-ins).
import { submissions } from '@/data/submissions';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The localStorage tables of quiz attempts and opened video links.
import { loadTable, saveTable } from '@/lib/mockDb';
// Extra tries that staff gave after the trainee used all tries.
import { extraAttemptsOf } from '@/data/attemptGrants';
// What a video link is: a YouTube or Vimeo player, or a link to open.
import { parseVideoLink } from '@/lib/videoLinks';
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
  reviewStatusOf,
  startOf,
} from '@/services/activityProgressStore';
// The browser file store: the files a trainee hands in, and the course files.
import { findFile, registerFileAccess } from '@/services/fileStorageService';
// Handed-in work: save it, read the newest one, and the activity deadline.
import { activityDueAt, latestSubmissionOf, recordSubmission } from '@/services/submissionService';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The ladder lock: a trainee's course above the current rung answers 403 COURSE_LOCKED.
import { requireLadderReached } from '@/services/courseLadder';

/*
 * Mock of the course learning API (Phase 2: Express + Prisma):
 *   GET  /api/courses/:courseId/learning        getCourseLearning(courseId)
 *   POST /api/activities/:activityId/open       openActivity(activityId)
 *   POST /api/activities/:activityId/complete   completeActivity(activityId, evidence)
 *   POST /api/courses/:courseId/progress/reset  resetCourseProgress(courseId)   (demo only, development builds)
 *
 * The rule that matters: the interface never gives credit. Clicking a checkpoint only opens
 * the activity, and no animation marks work as done. Credit comes from completeActivity(),
 * which checks the evidence here, on the "server": reading time, watch time, quiz answers
 * against a key the browser never gets, and a real written answer.
 *
 * Three more rules: only a course assigned to the learner opens (403 NOT_ENROLLED), a
 * completed course is locked (403 COURSE_COMPLETED): its activities cannot open again, and a
 * trainee works up the course ladder in order (403 COURSE_LOCKED above the current rung).
 *
 * Work a trainer reviews (an assignment, a practical task, a quiz with short answers) is saved as a
 * submission (submissionService). It counts as done for the order at once, so the trainee can go on,
 * but the course is completed only when the trainer passed all of it. Returned work opens again.
 *
 * The final assessment: every course ends with a final quiz, then a final assignment. They come last
 * in the order, so the final quiz opens only after every lesson is done, and the course is completed
 * only after the final quiz is passed and the trainer passed the final assignment.
 *
 * Attempts: a quiz, an assignment or a practical task can limit the tries (maxAttempts, null = no limit)
 * and can forbid a retake (retakeAllowed: false = one try). No tries left: 409 NO_ATTEMPTS_LEFT.
 *
 * Video links: a lesson or a video with a link (videoUrl) is complete only after the trainee started
 * the video (POST /api/activities/:id/video-opened, saved here on the "server").
 *   POST /api/activities/:activityId/video-opened  markVideoOpened(activityId)
 */

// The saved quiz attempts: { userId, activityId, score, passed, at }. One row per graded try.
const QUIZ_ATTEMPTS = 'quizAttempts';
const quizAttempts = loadTable(QUIZ_ATTEMPTS, []);
// The video links a trainee started: { userId, activityId, openedAt }.
const VIDEO_OPENS = 'videoOpens';
const videoOpens = loadTable(VIDEO_OPENS, []);

// Who may open a course file on the learner pages: a trainee who has the course (its videos and materials),
// and anyone who sees a course that is not a draft (its picture). The course builder adds the staff rules,
// but the trainee pages do not load the builder, so the learner rule lives here.
registerFileAccess((user, fileId) => {
  // The courses this person is enrolled in.
  const mine = new Set(enrollments.filter((row) => row.userId === user.id).map((row) => row.courseId));
  // A video or a material of a live activity in one of those courses.
  if (courseActivities.some((activity) => mine.has(activity.courseId) && (activity.videoFileId === fileId || activity.materials?.some((material) => material.fileId === fileId)))) return true;
  // The picture of a published or archived course.
  return courses.some((course) => course.thumbnailFileId === fileId && course.status !== COURSE_STATUS.DRAFT);
});

// Small grace for timer rounding between the browser and the "server" (milliseconds).
const TIMER_TOLERANCE_MS = 400;

// The badges. "test" gets the completed rows (in order) and the course facts and says if the badge is earned.
const ACHIEVEMENTS = [
  { id: 'first-bite', name: 'First bite', description: 'Complete your first activity.', icon: 'apple', test: (rows) => rows.length >= 1 },
  { id: 'builder', name: 'Hands-on builder', description: 'Hand in an assignment or a practical task.', icon: 'hammer', test: (rows, facts) => rows.some((row) => REVIEWED_TYPES.includes(facts.typeOf(row.activityId))) },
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

/** The enrollment of the user in the course, or a 403 error: only assigned courses open. */
function requireEnrollment(user, courseId) {
  // The user's row for this course, or undefined when nobody assigned it.
  const enrollment = findEnrollment(user.id, courseId);
  if (!enrollment) {
    // 403 Forbidden: the learner cannot start a course on their own.
    throw new ApiError({ status: 403, code: 'NOT_ENROLLED', message: `${ASSIGN_REQUEST_TEXT}.` });
  }
  // A trainee's course above the current rung of the ladder: 403 COURSE_LOCKED.
  requireLadderReached(user, courseId);
  return enrollment;
}

/** The same, plus a 403 error when the course is completed: a finished course is locked. */
function requireOpenEnrollment(user, courseId) {
  // First the assignment check above.
  const enrollment = requireEnrollment(user, courseId);
  // A completion date: the course is done and cannot be opened or done again.
  if (enrollment.completedAt) {
    throw new ApiError({ status: 403, code: 'COURSE_COMPLETED', message: 'You completed this course. Its activities are locked.' });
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

/** The chapter of an activity, or undefined. */
function chapterOf(activity) {
  return courseChapters.find((chapter) => chapter.id === activity.chapterId);
}

/** When the person started the activity's video link, or null. */
function videoOpenedAt(userId, activityId) {
  return videoOpens.find((row) => row.userId === userId && row.activityId === activityId)?.openedAt ?? null;
}

/**
 * The attempt rules of an assessment for a person, or null for lessons and videos.
 * used: graded quiz tries, or hand-ins of an assignment. max: the limit (1 when retakes are off), or null.
 */
export function attemptInfo(userId, activity) {
  if (!ASSESSMENT_TYPES.includes(activity.type)) return null;
  // Quiz tries are saved here; an assignment's tries are its hand-ins.
  const used =
    activity.type === ACTIVITY_TYPES.QUIZ
      ? quizAttempts.filter((row) => row.userId === userId && row.activityId === activity.id).length
      : submissions.filter((row) => row.userId === userId && row.activityId === activity.id).length;
  const retakeAllowed = activity.retakeAllowed ?? true;
  // No retake means one try, whatever the limit says.
  const base = retakeAllowed ? (activity.maxAttempts ?? null) : 1;
  // Staff can give extra tries (attemptGrantService); each grant adds one to a limited assessment.
  const extra = base === null ? 0 : extraAttemptsOf(userId, activity.id);
  const max = base === null ? null : base + extra;
  const left = max === null ? null : Math.max(0, max - used);
  return { used, max, left, retakeAllowed, extra, canAttempt: left === null || left > 0 };
}

/** 409 when the person has no tries left for this assessment. */
function requireAttemptLeft(userId, activity) {
  const info = attemptInfo(userId, activity);
  if (info && !info.canAttempt) {
    const message = info.retakeAllowed
      ? `You used all ${info.max} attempts. Ask your trainer for another attempt.`
      : info.extra > 0 ? `You used all ${info.max} attempts. Ask your trainer for another attempt.` : 'This assessment allows one attempt only. Ask your trainer for another attempt.';
    throw new ApiError({ status: 409, code: 'NO_ATTEMPTS_LEFT', message });
  }
}

/** The full learning state of a person in a course, as GET /api/courses/:id/learning sends it. */
function buildLearning(user, course, enrollment) {
  // The activities in order, and the completed rows.
  const activities = activitiesOf(course.id);
  const rows = completionsOf(user.id, course.id);
  const rowsById = new Map(rows.map((row) => [row.activityId, row]));
  // The first activity that is not done is the current objective (none in a completed course:
  // items a trainer added after the trainee finished do not open again).
  const current = enrollment.completedAt ? null : (activities.find((activity) => !rowsById.has(activity.id)) ?? null);

  // The chapters with their activities and statuses (no lesson text or quiz answers here).
  const chapters = courseChapters
    .filter((chapter) => chapter.courseId === course.id)
    .sort((a, b) => a.order - b.order)
    .map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      order: chapter.order,
      description: chapter.description ?? '',
      // The "Final assessment" chapter: the final quiz, then the final assignment.
      isFinal: Boolean(chapter.isFinal),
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
            description: activity.description ?? '',
            minutes: activity.minutes,
            xp: ACTIVITY_XP[activity.type],
            // The final quiz or final assignment of the course.
            isFinal: Boolean(chapter.isFinal),
            // A lesson with a video (a file or a link).
            hasVideo: Boolean(activity.videoFileId || activity.videoUrl),
            status,
            completedAt: row?.completedAt ?? null,
            score: row?.score ?? null,
            // Handed-in work: pending or passed (returned work has no completion row). null for the rest.
            review: row ? reviewStatusOf(row) : null,
          };
        }),
    }));

  // The numbers.
  const total = activities.length;
  const done = rows.length;
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  const stage = stageFor(percent);
  const nextStage = GAME_STAGES.find((candidate) => candidate.level === stage.level + 1) ?? null;
  // Completed only when every activity is done and every review passed (the store sets completedAt then).
  const isCompleted = Boolean(enrollment.completedAt);
  // Handed-in work the trainer has not passed yet.
  const pendingReviewCount = rows.filter((row) => row.submissionId && reviewStatusOf(row) === REVIEW_STATUS.PENDING).length;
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
    course: {
      id: course.id,
      title: course.title,
      categoryId: course.categoryId,
      lessonCount: course.lessonCount,
      description: course.description ?? '',
      level: course.level ?? null,
      objectives: course.objectives ?? [],
      durationMinutes: course.durationMinutes ?? null,
      trainer: trainer ? { id: trainer.id, name: trainer.name } : null,
    },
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
      // Every activity done, but some work still waits for the trainer.
      awaitingReview: !isCompleted && done >= total && pendingReviewCount > 0,
      pendingReviewCount,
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
 * 200: { activity, rules, startedAt, status }. 403 NOT_ENROLLED, COURSE_COMPLETED. 409 ACTIVITY_LOCKED.
 */
export async function openActivity(activityId) {
  const user = requireRequestUser();
  await wait(250);
  const activity = findActivity(activityId);
  // Assigned, and not completed yet.
  requireOpenEnrollment(user, activity.courseId);
  const status = statusOf(user, activity);
  if (status === ACTIVITY_STATUS.LOCKED) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.' });
  }
  // Start the timer only for work still to do. A completed activity opens for review.
  const startedAt = status === ACTIVITY_STATUS.CURRENT ? recordStart(user.id, activity.id) : null;
  // The enrollment, for the deadline of an assessment.
  const enrollment = findEnrollment(user.id, activity.courseId);
  // The activities before and after this one, for the "Next lesson" button.
  const ordered = activitiesOf(activity.courseId);
  const index = ordered.findIndex((candidate) => candidate.id === activity.id);
  const chapter = chapterOf(activity);
  // The newest quiz try (score and result), or null.
  const lastQuizAttempt = quizAttempts.filter((row) => row.userId === user.id && row.activityId === activity.id).at(-1) ?? null;
  return {
    status,
    startedAt,
    // Where the activity is in the course.
    position: { index: index + 1, total: ordered.length, previousId: ordered[index - 1]?.id ?? null, nextId: ordered[index + 1]?.id ?? null },
    chapter: chapter ? { id: chapter.id, title: chapter.title, isFinal: Boolean(chapter.isFinal) } : null,
    // The attempt rules and the tries used (assessments only), and the newest quiz try.
    attempts: attemptInfo(user.id, activity),
    lastAttempt: lastQuizAttempt ? { score: lastQuizAttempt.score, passed: lastQuizAttempt.passed, at: lastQuizAttempt.at } : null,
    // Has the trainee started the video link? (needed to complete a lesson with a link)
    videoOpened: Boolean(videoOpenedAt(user.id, activity.id)),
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
      isFinal: Boolean(chapter?.isFinal),
      // "What you will learn", and the video link (a YouTube or Vimeo player, or a link to open).
      intro: activity.intro ?? '',
      videoUrl: activity.videoUrl || null,
      videoLink: parseVideoLink(activity.videoUrl),
      content: activity.content ?? null,
      keyPoints: activity.keyPoints ?? null,
      durationSeconds: activity.durationSeconds ?? null,
      // The questions without answerIndex: the answer key stays on the "server". Older questions are multiple choice.
      questions:
        activity.questions?.map((question) => ({
          id: question.id,
          kind: question.kind ?? QUESTION_KINDS.MULTIPLE_CHOICE,
          text: question.text,
          options: question.options ?? [],
        })) ?? null,
      passPercent: activity.type === ACTIVITY_TYPES.QUIZ ? (activity.passPercent ?? QUIZ_PASS_PERCENT) : (activity.passPercent ?? null),
      prompt: activity.prompt ?? null,
      description: activity.description ?? '',
      instructions: activity.instructions ?? '',
      checklist: activity.checklist ?? null,
      // What the trainee hands in (older assignments: a written answer).
      formats: REVIEWED_TYPES.includes(activity.type) ? (activity.formats ?? [SUBMISSION_FORMATS.TEXT]) : null,
      marks: activity.marks ?? null,
      // The attempt rules as the trainer set them (null = no limit).
      maxAttempts: activity.maxAttempts ?? null,
      retakeAllowed: activity.retakeAllowed ?? true,
      // How many questions, and the total marks (a quiz: one mark per question).
      questionCount: activity.questions?.length ?? null,
      totalMarks: activity.type === ACTIVITY_TYPES.QUIZ ? (activity.questions?.length ?? 0) : (activity.marks ?? null),
      dueAt: activityDueAt(activity, enrollment),
      // An uploaded video (the page asks fileStorageService for its URL).
      videoFile: activity.videoFileId ? publicFile(activity.videoFileId) : null,
      // The files, links and notes under the activity.
      materials: (activity.materials ?? []).map((material) => ({
        id: material.id,
        kind: material.kind,
        title: material.title,
        url: material.url ?? null,
        text: material.text ?? null,
        downloadable: Boolean(material.downloadable),
        file: material.fileId ? publicFile(material.fileId) : null,
      })),
    },
    // The newest hand-in and the trainer's feedback (assessments the trainer reviews), or null.
    submission: latestSubmissionOf(user.id, activity.id),
  };
}

/** The public fields of a stored file, or null. */
function publicFile(fileId) {
  const file = findFile(fileId);
  return file ? { id: file.id, name: file.name, mimeType: file.mimeType, size: file.size } : null;
}

/** Check a written answer: long enough, enough words, and not one character repeated. */
function checkWrittenAnswer(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (text.length < ASSIGNMENT_MIN_CHARACTERS) {
    rejectEvidence('ANSWER_TOO_SHORT', `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.`, 'text');
  }
  if (words.length < 20 || new Set(text.toLowerCase().replace(/\s/g, '')).size < 10) {
    rejectEvidence('ANSWER_NOT_VALID', 'Write a real answer in full sentences.', 'text');
  }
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
 *   quiz:        short-answer questions take text: { q3: 'My answer ...' } (the trainer marks them)
 *   assignment, practical: { text, link, fileId } in the formats the activity allows (at least one)
 * 200: { passed, score, results, xpAwarded, learning, newAchievements, stageUp, courseCompleted }
 *      (a failed quiz gives passed: false and no credit)
 * 403: NOT_ENROLLED, COURSE_COMPLETED.
 * 409: ACTIVITY_LOCKED, ALREADY_COMPLETED, NOT_STARTED.  422: the evidence is not enough.
 */
export async function completeActivity(activityId, evidence = {}) {
  const user = requireRequestUser();
  await wait(450);
  const activity = findActivity(activityId);
  // Assigned, and not completed yet.
  const enrollment = requireOpenEnrollment(user, activity.courseId);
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
  // Work the trainer reviews, saved as a submission (null for the rest).
  let submission = null;

  if (activity.type === ACTIVITY_TYPES.LESSON) {
    // A lesson: open long enough, and read to the end.
    if (openMs + TIMER_TOLERANCE_MS < MIN_READING_SECONDS * 1000) {
      rejectEvidence('READING_TOO_SHORT', `Read the lesson for at least ${MIN_READING_SECONDS} seconds.`);
    }
    if (evidence.reachedEnd !== true) rejectEvidence('READING_NOT_FINISHED', 'Scroll to the end of the lesson first.');
    // A lesson with a video link: the trainee must start the video too.
    if (activity.videoUrl && !videoOpenedAt(user.id, activity.id)) rejectEvidence('VIDEO_NOT_OPENED', 'Play or open the lesson video first.');
  } else if (activity.type === ACTIVITY_TYPES.VIDEO && activity.videoUrl) {
    // A video link: the trainee started it here, and the lesson was open for the minimum time.
    if (!videoOpenedAt(user.id, activity.id)) rejectEvidence('VIDEO_NOT_OPENED', 'Play or open the video first.');
    if (openMs + TIMER_TOLERANCE_MS < MIN_READING_SECONDS * 1000) rejectEvidence('VIDEO_NOT_WATCHED', 'Watch the video before you mark it complete.');
  } else if (activity.type === ACTIVITY_TYPES.VIDEO) {
    // A video: watched long enough, both by the player's count and by the "server" clock.
    const needed = activity.durationSeconds * VIDEO_WATCH_RATIO;
    if (!(Number(evidence.watchedSeconds) >= needed) || openMs + TIMER_TOLERANCE_MS < needed * 1000) {
      rejectEvidence('VIDEO_NOT_WATCHED', `Watch at least ${Math.round(VIDEO_WATCH_RATIO * 100)}% of the video.`);
    }
  } else if (activity.type === ACTIVITY_TYPES.QUIZ) {
    // A quiz: every question answered, then graded against the answer key.
    const answers = evidence.answers ?? {};
    // Short answers are text for the trainer; the other questions are marked here at once.
    const isShort = (question) => question.kind === QUESTION_KINDS.SHORT_ANSWER;
    const unanswered = activity.questions.find((question) =>
      isShort(question) ? String(answers[question.id] ?? '').trim().length < 10 : !Number.isInteger(answers[question.id]),
    );
    if (unanswered) {
      rejectEvidence('QUIZ_INCOMPLETE', isShort(unanswered) ? 'Answer every question (short answers need 10 characters or more).' : 'Answer every question.', unanswered.id);
    }
    // Tries left? (checked after the answers, so an incomplete form does not use a try)
    requireAttemptLeft(user.id, activity);
    const marked = activity.questions.filter((question) => !isShort(question));
    results = marked.map((question) => ({ questionId: question.id, correct: answers[question.id] === question.answerIndex }));
    // The score of the marked questions (null when every question is a short answer).
    score = results.length === 0 ? null : Math.round((results.filter((result) => result.correct).length / results.length) * 100);
    // Below the pass mark: no credit. The learner can try again.
    const passPercent = activity.passPercent ?? QUIZ_PASS_PERCENT;
    const passed = score === null || score >= passPercent;
    // Save the graded try (it counts against the attempt limit).
    quizAttempts.push({ userId: user.id, activityId: activity.id, score, passed, at: new Date().toISOString() });
    saveTable(QUIZ_ATTEMPTS, quizAttempts);
    if (!passed) {
      return { passed: false, score, results, attempts: attemptInfo(user.id, activity), xpAwarded: 0, learning: null, newAchievements: [], stageUp: null, courseCompleted: false };
    }
    // Short answers: save them for the trainer.
    const shortAnswers = activity.questions.filter(isShort);
    if (shortAnswers.length > 0) {
      submission = recordSubmission({
        user,
        activity,
        answers: Object.fromEntries(shortAnswers.map((question) => [question.id, String(answers[question.id]).trim()])),
        autoScore: score,
      });
    }
  } else if (REVIEWED_TYPES.includes(activity.type)) {
    // An assignment or a practical task: tries left, then real work in the formats the activity allows.
    requireAttemptLeft(user.id, activity);
    const formats = activity.formats ?? [SUBMISSION_FORMATS.TEXT];
    const text = formats.includes(SUBMISSION_FORMATS.TEXT) ? String(evidence.text ?? '').trim() : '';
    const link = formats.includes(SUBMISSION_FORMATS.LINK) ? String(evidence.link ?? '').trim() : '';
    const fileId = formats.includes(SUBMISSION_FORMATS.FILE) ? (evidence.fileId ?? null) : null;
    // At least one part. With a written answer only, the text is required.
    if (!text && !link && !fileId) {
      rejectEvidence('SUBMISSION_EMPTY', formats.length === 1 && formats[0] === SUBMISSION_FORMATS.TEXT ? `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.` : 'Hand in your work: write an answer, add a link or upload a file.', formats[0]);
    }
    if (text) checkWrittenAnswer(text);
    if (link && !/^https?:\/\/\S+\.\S+/.test(link)) rejectEvidence('LINK_NOT_VALID', 'Enter a full link that starts with https://.', 'link');
    // The file must be one this trainee uploaded.
    if (fileId && findFile(fileId)?.uploadedById !== user.id) rejectEvidence('FILE_NOT_VALID', 'Upload the file again.', 'file');
    submission = recordSubmission({ user, activity, text: text || null, link: link || null, fileId });
  }

  // The state before, to find new badges and a stage change.
  const before = buildLearning(user, course, enrollment);
  // The XP: the activity XP, plus a bonus for a perfect quiz.
  const xpAwarded = ACTIVITY_XP[activity.type] + (score === 100 ? PERFECT_QUIZ_BONUS_XP : 0);
  // Save the completion. This also updates the enrollment (lesson count, dates, quiz score).
  addCompletion({ userId: user.id, courseId: course.id, activityId: activity.id, completedAt: new Date().toISOString(), score, xp: xpAwarded, submissionId: submission?.id ?? null });
  // The state after.
  const learning = buildLearning(user, course, enrollment);
  const earnedBefore = new Set(before.achievements.filter((badge) => badge.earned).map((badge) => badge.id));

  return {
    passed: true,
    score,
    results,
    // The hand-in that waits for the trainer, or null.
    submission: submission ? latestSubmissionOf(user.id, activity.id) : null,
    xpAwarded,
    learning,
    newAchievements: learning.achievements.filter((badge) => badge.earned && !earnedBefore.has(badge.id)),
    stageUp: learning.progress.stage.level > before.progress.stage.level ? learning.progress.stage : null,
    courseCompleted: learning.progress.isCompleted && !before.progress.isCompleted,
  };
}

/**
 * Mock POST /api/courses/:courseId/progress/reset: demo only, go back to the starting progress.
 * It exists only in development builds (import.meta.env.DEV). A production build answers
 * 404, like an API that has no such route.
 */
export async function resetCourseProgress(courseId) {
  const user = requireRequestUser();
  await wait(300);
  // Vite sets import.meta.env.DEV to true for "npm run dev" and false for "npm run build".
  if (!import.meta.env.DEV) {
    throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'This action does not exist.' });
  }
  const course = findCourse(courseId);
  const enrollment = requireEnrollment(user, courseId);
  resetPair(user.id, courseId);
  // Clear the quiz tries and the opened videos of this course too.
  const ids = new Set(activitiesOf(courseId).map((activity) => activity.id));
  for (const [rows, table] of [[quizAttempts, QUIZ_ATTEMPTS], [videoOpens, VIDEO_OPENS]]) {
    for (let index = rows.length - 1; index >= 0; index -= 1) if (rows[index].userId === user.id && ids.has(rows[index].activityId)) rows.splice(index, 1);
    saveTable(table, rows);
  }
  return buildLearning(user, course, enrollment);
}

/**
 * Mock POST /api/activities/:activityId/video-opened: the trainee started the video link
 * (pressed play on the embedded player, or opened the link). The completion check needs it.
 * 200: { videoOpened: true }. 403 NOT_ENROLLED, COURSE_COMPLETED. 409 ACTIVITY_LOCKED. 422 NO_VIDEO_LINK.
 */
export async function markVideoOpened(activityId) {
  const user = requireRequestUser();
  await wait(150);
  const activity = findActivity(activityId);
  requireOpenEnrollment(user, activity.courseId);
  if (!activity.videoUrl) throw new ApiError({ status: 422, code: 'NO_VIDEO_LINK', message: 'This lesson has no video link.' });
  if (statusOf(user, activity) === ACTIVITY_STATUS.LOCKED) {
    throw new ApiError({ status: 409, code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.' });
  }
  // The first start counts; later starts change nothing.
  if (!videoOpenedAt(user.id, activity.id)) {
    videoOpens.push({ userId: user.id, activityId: activity.id, openedAt: new Date().toISOString() });
    saveTable(VIDEO_OPENS, videoOpens);
  }
  return { videoOpened: true };
}
