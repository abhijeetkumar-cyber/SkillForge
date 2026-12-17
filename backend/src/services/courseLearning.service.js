/**
 * Course learning (Phase 7): the backend of client/src/services/courseLearningService.js.
 *
 *   GET  /courses/:courseId/learning            getCourseLearning     the outline, statuses, numbers, badges
 *   POST /activities/:activityId/open           openActivity          starts the server's timer; the activity body
 *   POST /activities/:activityId/video-opened   markVideoOpened       the trainee started a video LINK
 *   POST /activities/:activityId/progress       recordVideoProgress   a heartbeat of an uploaded video (new, plan S5)
 *   POST /activities/:activityId/complete       completeActivity      the evidence; the server decides
 *   POST /courses/:courseId/progress/reset      resetCourseProgress   demo only: never in production
 *
 * The rule that matters: the page never gives credit. Credit comes from completeActivity(),
 * which checks the evidence HERE: reading time on the server's clock, the video time the server
 * counted from heartbeats, quiz answers against a key the browser never gets, and real written work.
 *
 * Only an assigned course opens (403 NOT_ENROLLED), and a trainee follows the learning path (403
 * COURSE_LOCKED). A completed course opens for REVIEW only (4.86): the trainee reads every lesson,
 * video and their own results again, but no new work is saved (403 COURSE_COMPLETED on complete). Inside a course
 * the activities go in order: only the current one can be completed (409 ACTIVITY_LOCKED).
 */

const mongoose = require('mongoose');
const { courseVersionOf } = require('../models/courseVersion');
const { Course, Activity, User, ActivityProgress, QuizAttempt, Submission, Enrollment, Certificate } = require('../models');
const {
  ACTIVITY_TYPES,
  ACTIVITY_XP,
  ACTIVITY_STATUS,
  REVIEWED_TYPES,
  PERFECT_QUIZ_BONUS_XP,
  QUIZ_PASS_PERCENT,
  MIN_READING_SECONDS,
  VIDEO_WATCH_RATIO,
  ASSIGNMENT_MIN_CHARACTERS,
  SHORT_ANSWER_MIN_CHARACTERS,
  TIMER_TOLERANCE_MS,
  VIDEO_BEAT_MAX_SECONDS,
  GAME_STAGES,
  QUESTION_KINDS,
  SUBMISSION_FORMATS,
  REVIEW_STATUS,
  FILE_STATUS,
} = require('../models/enums');
const { env } = require('../config/env');
const { ApiError } = require('../utils/ApiError');
const { parseVideoLink } = require('../utils/videoLinks');
const { requireCourseOpen } = require('./learningPath.service');
const progressStore = require('./progress.service');
const attempts = require('./attempts.service');
const submissions = require('./submission.service');
const files = require('./file.service');
const { idOf, iso, nameRef } = require('./presenters');

// The text of a course nobody assigned to the learner (constants/training.js ASSIGN_REQUEST_TEXT).
const ASSIGN_REQUEST_TEXT = 'Ask your trainer or manager to assign this course';

const courseNotFound = () => new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
const activityNotFound = () => new ApiError({ status: 404, code: 'ACTIVITY_NOT_FOUND', message: 'This activity does not exist.' });
const activityLocked = () => new ApiError({ status: 409, code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.' });
const alreadyCompleted = () => new ApiError({ status: 409, code: 'ALREADY_COMPLETED', message: 'You already completed this activity.' });
// Two requests changed the same progress at the same moment (two tabs, a double click).
const progressChanged = () =>
  new ApiError({ status: 409, code: 'PROGRESS_CHANGED', message: 'This activity changed at the same moment in another window. Load it again.' });
/** A 422 error for evidence that does not prove the work. */
const rejectEvidence = (code, message, field = null) => new ApiError({ status: 422, code, message, field });

/** true for MongoDB's "duplicate key" error (a unique index refused the row). */
const isDuplicate = (error) => error?.code === 11000;

// The badges. "test" gets the completed rows (in order) and the course facts.
const ACHIEVEMENTS = [
  { id: 'first-bite', name: 'First bite', description: 'Complete your first activity.', icon: 'apple', test: (rows) => rows.length >= 1 },
  { id: 'builder', name: 'Hands-on builder', description: 'Hand in an assignment or a practical task.', icon: 'hammer', test: (rows, facts) => rows.some((row) => REVIEWED_TYPES.includes(facts.typeOf(row.activityId))) },
  {
    id: 'chapter-champion',
    name: 'Chapter champion',
    description: 'Finish every activity of one chapter.',
    icon: 'book',
    test: (rows, facts) => facts.chapters.some((chapter) => chapter.activityIds.length > 0 && chapter.activityIds.every((id) => rows.some((row) => String(row.activityId) === id))),
  },
  { id: 'quiz-ace', name: 'Quiz ace', description: 'Score 100% on a quiz.', icon: 'target', test: (rows) => rows.some((row) => row.score === 100) },
  { id: 'halfway', name: 'Halfway hero', description: 'Finish half of the course.', icon: 'flag', test: (rows, facts) => rows.length * 2 >= facts.total },
  { id: 'course-master', name: 'Course master', description: 'Finish every activity of the course.', icon: 'trophy', test: (rows, facts) => rows.length >= facts.total },
];

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

/** A course by id, or 404. */
async function findCourse(courseId) {
  const course = mongoose.isValidObjectId(courseId) ? await Course.findById(courseId).lean() : null;
  if (!course) throw courseNotFound();
  return course;
}

/** An activity by id, or 404. `withAnswers` loads the quiz key (only the marking code asks). */
async function findActivity(activityId, { withAnswers = false } = {}) {
  if (!mongoose.isValidObjectId(activityId)) throw activityNotFound();
  const query = Activity.findById(activityId);
  if (withAnswers) query.select('+questions.answerIndex');
  const activity = await query.lean();
  if (!activity) throw activityNotFound();
  return activity;
}

/** The user's enrollment in the course, or 403 NOT_ENROLLED; then the learning path lock (403 COURSE_LOCKED). */
async function requireEnrollment(user, courseId) {
  const enrollment = await Enrollment.findOne({ userId: user._id, courseId }).lean();
  if (!enrollment) throw new ApiError({ status: 403, code: 'NOT_ENROLLED', message: `${ASSIGN_REQUEST_TEXT}.` });
  await requireCourseOpen(user, courseId);
  return enrollment;
}

/** The same, plus 403 COURSE_COMPLETED: a finished course takes no new work (it still opens for review). */
async function requireOpenEnrollment(user, courseId) {
  const enrollment = await requireEnrollment(user, courseId);
  if (enrollment.completedAt) {
    throw new ApiError({ status: 403, code: 'COURSE_COMPLETED', message: 'You completed this course. You can review it, but no new work is saved.' });
  }
  return enrollment;
}

/** completed, current or locked, for one activity. */
function statusIn(activity, activities, progress, enrollment) {
  if (progress.get(String(activity._id))?.completedAt) return ACTIVITY_STATUS.COMPLETED;
  const current = progressStore.currentActivityOf(activities, progress, enrollment);
  return current && String(current._id) === String(activity._id) ? ACTIVITY_STATUS.CURRENT : ACTIVITY_STATUS.LOCKED;
}

// ---------------------------------------------------------------------------
// The learning state (GET /courses/:courseId/learning)
// ---------------------------------------------------------------------------

/** The learner level for a completion percent: the highest stage whose start is reached. */
const stageFor = (percent) => [...GAME_STAGES].reverse().find((stage) => percent >= stage.fromPercent);

/** The badges of a person in a course, each with "earned" and the date it was earned. */
function achievementsFor(rows, facts) {
  return ACHIEVEMENTS.map((badge) => {
    let earnedAt = null;
    for (let count = 1; count <= rows.length && !earnedAt; count += 1) {
      if (badge.test(rows.slice(0, count), facts)) earnedAt = rows[count - 1].completedAt;
    }
    return { id: badge.id, name: badge.name, description: badge.description, icon: badge.icon, earned: Boolean(earnedAt), earnedAt: iso(earnedAt) };
  });
}

/** The review status of each submission behind these rows. */
async function reviewStatusMap(rows) {
  const ids = rows.map((row) => row.submissionId).filter(Boolean);
  if (ids.length === 0) return new Map();
  const found = await Submission.find({ _id: mongoose.trusted({ $in: ids }) }).select('status').lean();
  return new Map(found.map((row) => [String(row._id), row.status]));
}

/** The full learning state of a person in a course (the mock's buildLearning). */
async function buildLearning(user, course, enrollment) {
  const [{ modules, activities }, progress, trainer] = await Promise.all([
    progressStore.outlineOf(course._id),
    progressStore.progressOf(user._id, course._id),
    User.findById(course.trainerId).select('name').lean(),
  ]);
  const rows = progressStore.completedRows(progress, activities);
  const statuses = await reviewStatusMap(rows);
  const reviewOf = (row) => (row?.submissionId ? (statuses.get(String(row.submissionId)) ?? null) : null);
  const current = progressStore.currentActivityOf(activities, progress, enrollment);

  const chapters = modules.map((module) => ({
    id: idOf(module),
    title: module.title,
    order: module.order,
    description: module.description ?? '',
    isFinal: Boolean(module.isFinal),
    activities: activities
      .filter((activity) => String(activity.moduleId) === String(module._id))
      .map((activity) => {
        const row = progress.get(String(activity._id));
        const done = Boolean(row?.completedAt);
        let status = ACTIVITY_STATUS.LOCKED;
        if (done) status = ACTIVITY_STATUS.COMPLETED;
        else if (current && String(current._id) === String(activity._id)) status = ACTIVITY_STATUS.CURRENT;
        return {
          id: idOf(activity),
          chapterId: idOf(module),
          order: activity.order,
          type: activity.type,
          title: activity.title,
          description: activity.description ?? '',
          minutes: activity.minutes,
          xp: ACTIVITY_XP[activity.type],
          isFinal: Boolean(module.isFinal),
          hasVideo: Boolean(activity.videoFileId || activity.videoUrl),
          status,
          completedAt: done ? iso(row.completedAt) : null,
          score: done ? (row.score ?? null) : null,
          // Handed-in work: pending or passed (returned work has no completion). null for the rest.
          review: done ? reviewOf(row) : null,
        };
      }),
  }));

  const total = activities.length;
  const doneCount = rows.length;
  const percent = total === 0 ? 0 : Math.round((doneCount / total) * 100);
  const stage = stageFor(percent);
  const nextStage = GAME_STAGES.find((candidate) => candidate.level === stage.level + 1) ?? null;
  const isCompleted = Boolean(enrollment.completedAt);
  const pendingReviewCount = rows.filter((row) => reviewOf(row) === REVIEW_STATUS.PENDING).length;
  const startedAt = enrollment.startedAt ?? rows[0]?.completedAt ?? null;
  const completedAt = isCompleted ? (enrollment.completedAt ?? rows[rows.length - 1]?.completedAt ?? null) : null;
  const facts = {
    total,
    typeOf: (activityId) => activities.find((activity) => String(activity._id) === String(activityId))?.type,
    chapters: chapters.map((chapter) => ({ activityIds: chapter.activities.map((activity) => activity.id) })),
  };
  const achievements = achievementsFor(rows, facts);

  return {
    course: {
      id: idOf(course),
      title: course.title,
      categoryId: course.categoryId,
      lessonCount: course.lessonCount,
      description: course.description ?? '',
      level: course.level ?? null,
      objectives: course.objectives ?? [],
      durationMinutes: course.durationMinutes ?? null,
      trainer: nameRef(trainer),
    },
    trainee: { id: idOf(user), name: user.name, jobTitle: user.jobTitle ?? '', avatarUrl: null },
    chapters,
    currentActivityId: current ? idOf(current) : null,
    progress: {
      completedCount: doneCount,
      totalCount: total,
      remainingCount: total - doneCount,
      percent,
      xp: rows.reduce((sum, row) => sum + (row.xp ?? 0), 0),
      // The most XP the course can give: every activity, plus the bonus for each perfect quiz.
      totalXp: activities.reduce((sum, activity) => sum + ACTIVITY_XP[activity.type] + (activity.type === ACTIVITY_TYPES.QUIZ ? PERFECT_QUIZ_BONUS_XP : 0), 0),
      stage,
      nextStage: nextStage ? { ...nextStage, activitiesNeeded: Math.max(0, Math.ceil((total * nextStage.fromPercent) / 100) - doneCount) } : null,
      isCompleted,
      awaitingReview: !isCompleted && doneCount >= total && pendingReviewCount > 0,
      pendingReviewCount,
      startedAt: iso(startedAt),
      completedAt: iso(completedAt),
      durationMs: startedAt && completedAt ? new Date(completedAt) - new Date(startedAt) : null,
    },
    achievements,
    nextAchievement: achievements.find((badge) => !badge.earned) ?? null,
  };
}

/**
 * GET /courses/:courseId/learning
 * 200: the learning state. 403 NOT_ENROLLED, COURSE_LOCKED. 404 COURSE_NOT_FOUND.
 */
async function getCourseLearning(user, courseId) {
  const course = await findCourse(courseId);
  const enrollment = await requireEnrollment(user, course._id);
  return buildLearning(user, course, enrollment);
}

// ---------------------------------------------------------------------------
// Open an activity
// ---------------------------------------------------------------------------

/** The progress row of a person and activity, made when there is none. */
async function ensureRow(user, activity) {
  await ActivityProgress.updateOne({ userId: user._id, activityId: activity._id }, { $setOnInsert: { courseId: activity.courseId } }, { upsert: true });
}

/** Saves the first open of the activity (a reload does not reset the timer). Returns the start time. */
async function recordStart(user, activity, now) {
  await ensureRow(user, activity);
  await ActivityProgress.updateOne({ userId: user._id, activityId: activity._id, startedAt: null }, { $set: { startedAt: now } });
  return (await ActivityProgress.findOne({ userId: user._id, activityId: activity._id }).select('startedAt').lean()).startedAt;
}

/** { id, name, mimeType, size } of the ready files, by id. */
async function fileRefs(fileIds) {
  const info = await files.fileInfoMap(fileIds.filter(Boolean));
  return (fileId) => {
    const file = fileId ? info.get(String(fileId)) : null;
    return file ? { id: file.id, name: file.name, mimeType: file.mimeType, size: file.size } : null;
  };
}

/**
 * POST /activities/:activityId/open: start (or review) an activity.
 * It saves the start time on the server and sends the activity body. Quiz questions come
 * without their answers.
 * A completed course opens every item for review (reviewOnly: true): no timer starts and nothing is saved.
 * 200: { status, reviewOnly, startedAt, position, chapter, attempts, lastAttempt, videoOpened, watchedSeconds, rules, activity, submission }
 * 403 NOT_ENROLLED, COURSE_LOCKED.  404 ACTIVITY_NOT_FOUND.  409 ACTIVITY_LOCKED.
 */
async function openActivity(user, activityId) {
  const activity = await findActivity(activityId);
  const enrollment = await requireEnrollment(user, activity.courseId);
  const reviewOnly = Boolean(enrollment.completedAt);
  const [{ modules, activities }, progress] = await Promise.all([progressStore.outlineOf(activity.courseId), progressStore.progressOf(user._id, activity.courseId)]);
  const status = statusIn(activity, activities, progress, enrollment);
  // In a completed course every item opens (even one the trainer added after the completion).
  if (status === ACTIVITY_STATUS.LOCKED && !reviewOnly) throw activityLocked();
  // The timer starts only for work still to do. A completed activity, or any item of a completed course, opens for review.
  const startedAt = status === ACTIVITY_STATUS.CURRENT && !reviewOnly ? await recordStart(user, activity, new Date()) : null;
  const row = progress.get(String(activity._id));
  const index = activities.findIndex((candidate) => String(candidate._id) === String(activity._id));
  const chapter = modules.find((module) => String(module._id) === String(activity.moduleId)) ?? null;
  const [attemptRule, lastQuizAttempt, submission, fileOf] = await Promise.all([
    attempts.attemptInfo(user._id, activity),
    QuizAttempt.findOne({ userId: user._id, activityId: activity._id }).sort({ attempt: -1 }).lean(),
    REVIEWED_TYPES.includes(activity.type) || activity.type === ACTIVITY_TYPES.QUIZ ? submissions.latestSubmissionOf(user._id, activity._id) : null,
    fileRefs([activity.videoFileId, ...(activity.materials ?? []).map((material) => material.fileId)]),
  ]);
  const isFinal = Boolean(chapter?.isFinal);
  return {
    status,
    reviewOnly,
    startedAt: iso(startedAt),
    position: {
      index: index + 1,
      total: activities.length,
      previousId: idOf(activities[index - 1]),
      nextId: idOf(activities[index + 1]),
    },
    chapter: chapter ? { id: idOf(chapter), title: chapter.title, isFinal } : null,
    attempts: attemptRule,
    lastAttempt: lastQuizAttempt ? { score: lastQuizAttempt.score, passed: lastQuizAttempt.passed, at: iso(lastQuizAttempt.createdAt) } : null,
    videoOpened: Boolean(row?.videoOpenedAt),
    // The seconds of an uploaded video the server counted (heartbeats). New in the API (plan S5).
    watchedSeconds: Math.floor((row?.watchedSeconds ?? 0) * 10) / 10,
    rules: {
      minReadingSeconds: MIN_READING_SECONDS,
      videoWatchRatio: VIDEO_WATCH_RATIO,
      quizPassPercent: QUIZ_PASS_PERCENT,
      assignmentMinCharacters: ASSIGNMENT_MIN_CHARACTERS,
      // How often the player sends a heartbeat (seconds); a beat never adds more than videoBeatMaxSeconds.
      videoBeatSeconds: VIDEO_BEAT_MAX_SECONDS / 2,
      videoBeatMaxSeconds: VIDEO_BEAT_MAX_SECONDS,
    },
    activity: {
      id: idOf(activity),
      courseId: idOf(activity.courseId),
      type: activity.type,
      title: activity.title,
      minutes: activity.minutes,
      xp: ACTIVITY_XP[activity.type],
      isFinal,
      intro: activity.intro ?? '',
      videoUrl: activity.videoUrl || null,
      videoLink: parseVideoLink(activity.videoUrl),
      content: activity.type === ACTIVITY_TYPES.LESSON ? (activity.content ?? []) : null,
      keyPoints: activity.keyPoints?.length ? activity.keyPoints : null,
      durationSeconds: activity.durationSeconds ?? null,
      // The questions without answerIndex: the answer key stays on the server.
      questions:
        activity.questions?.map((question) => ({ id: question.id, kind: question.kind ?? QUESTION_KINDS.MULTIPLE_CHOICE, text: question.text, options: question.options ?? [] })) ?? null,
      passPercent: activity.type === ACTIVITY_TYPES.QUIZ ? (activity.passPercent ?? QUIZ_PASS_PERCENT) : (activity.passPercent ?? null),
      prompt: activity.prompt ?? null,
      description: activity.description ?? '',
      instructions: activity.instructions ?? '',
      checklist: REVIEWED_TYPES.includes(activity.type) ? (activity.checklist ?? []) : null,
      formats: REVIEWED_TYPES.includes(activity.type) ? (activity.formats ?? [SUBMISSION_FORMATS.TEXT]) : null,
      marks: activity.marks ?? null,
      maxAttempts: activity.maxAttempts ?? null,
      retakeAllowed: activity.retakeAllowed ?? true,
      questionCount: activity.questions?.length ?? null,
      totalMarks: activity.type === ACTIVITY_TYPES.QUIZ ? (activity.questions?.length ?? 0) : (activity.marks ?? null),
      dueAt: iso(progressStore.activityDueAt(activity, enrollment)),
      // An uploaded video (the page asks GET /files/:id/url for a signed link).
      videoFile: fileOf(activity.videoFileId),
      materials: (activity.materials ?? []).map((material) => ({
        id: idOf(material),
        kind: material.kind,
        title: material.title,
        url: material.url ?? null,
        text: material.text ?? null,
        downloadable: Boolean(material.downloadable),
        file: fileOf(material.fileId),
      })),
    },
    // The newest hand-in and the trainer's feedback (work a trainer reviews), or null.
    submission,
  };
}

// ---------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------

/** The activity and the enrollment, for the two video routes. reviewOnly: the course is completed (nothing is saved). */
async function videoContext(user, activityId) {
  const activity = await findActivity(activityId);
  const enrollment = await requireEnrollment(user, activity.courseId);
  return { activity, enrollment, reviewOnly: Boolean(enrollment.completedAt) };
}

/** 409 ACTIVITY_LOCKED unless the activity is current or completed. Returns the status. */
async function requireReached(user, activity, enrollment) {
  const [{ activities }, progress] = await Promise.all([progressStore.outlineOf(activity.courseId), progressStore.progressOf(user._id, activity.courseId)]);
  const status = statusIn(activity, activities, progress, enrollment);
  if (status === ACTIVITY_STATUS.LOCKED) throw activityLocked();
  return status;
}

/**
 * POST /activities/:activityId/video-opened: the trainee started the video LINK (pressed play
 * on the embedded player, or opened the link). The completion check needs it.
 * 200: { videoOpened: true }. 403 NOT_ENROLLED. 409 ACTIVITY_LOCKED. 422 NO_VIDEO_LINK.
 * In a completed course (review) the video plays, and nothing is saved.
 */
async function markVideoOpened(user, activityId) {
  const { activity, enrollment, reviewOnly } = await videoContext(user, activityId);
  if (!activity.videoUrl) throw new ApiError({ status: 422, code: 'NO_VIDEO_LINK', message: 'This lesson has no video link.' });
  if (reviewOnly) return { videoOpened: true };
  await requireReached(user, activity, enrollment);
  // The first start counts; later starts change nothing.
  await ensureRow(user, activity);
  await ActivityProgress.updateOne({ userId: user._id, activityId: activity._id, videoOpenedAt: null }, { $set: { videoOpenedAt: new Date() } });
  return { videoOpened: true };
}

/** The watch time an uploaded video needs: VIDEO_WATCH_RATIO of its length. */
const neededSecondsOf = (activity) => (activity.durationSeconds ?? 0) * VIDEO_WATCH_RATIO;

/**
 * POST /activities/:activityId/progress  Body: { paused } (optional)
 * A heartbeat of an uploaded video (new, plan S5, decision 2026-12-13): the player sends one
 * about every videoBeatSeconds while the video plays, and one with paused: true when it stops.
 * Each beat adds the time since the previous beat, never more than VIDEO_BEAT_MAX_SECONDS, so
 * the server's count can never run faster than the clock. A paused beat stops the clock.
 * 200: { watchedSeconds, neededSeconds, durationSeconds }
 * 403 NOT_ENROLLED, COURSE_LOCKED   409 ACTIVITY_LOCKED, NOT_STARTED   422 NO_VIDEO_FILE
 * In a completed course (review) a beat changes nothing and answers the saved count.
 */
async function recordVideoProgress(user, activityId, { paused = false } = {}) {
  const { activity, enrollment, reviewOnly } = await videoContext(user, activityId);
  if (activity.type !== ACTIVITY_TYPES.VIDEO || activity.videoUrl) {
    throw new ApiError({ status: 422, code: 'NO_VIDEO_FILE', message: 'This activity has no video that counts watch time.' });
  }
  const answer = (row) => ({
    watchedSeconds: Math.floor((row?.watchedSeconds ?? 0) * 10) / 10,
    neededSeconds: neededSecondsOf(activity),
    durationSeconds: activity.durationSeconds ?? null,
  });
  const filter = { userId: user._id, activityId: activity._id };
  if (reviewOnly) return answer(await ActivityProgress.findOne(filter).lean());
  const status = await requireReached(user, activity, enrollment);
  const row = await ActivityProgress.findOne(filter).lean();
  // A completed video changes nothing.
  if (status === ACTIVITY_STATUS.COMPLETED) return answer(row);
  if (!row?.startedAt) throw new ApiError({ status: 409, code: 'NOT_STARTED', message: 'Open the activity before you watch the video.' });

  const now = new Date();
  const credit = row.lastBeatAt ? Math.min(Math.max(0, (now - row.lastBeatAt) / 1000), VIDEO_BEAT_MAX_SECONDS) : 0;
  const limit = activity.durationSeconds ?? Infinity;
  const watchedSeconds = Math.min(limit, (row.watchedSeconds ?? 0) + credit);
  // Only the row we read: a beat that arrived at the same moment does not count twice.
  const { modifiedCount } = await ActivityProgress.updateOne(
    { ...filter, lastBeatAt: row.lastBeatAt },
    { $set: { watchedSeconds, lastBeatAt: paused ? null : now } },
  );
  if (modifiedCount === 0) return answer(await ActivityProgress.findOne(filter).lean());
  return answer({ watchedSeconds });
}

// ---------------------------------------------------------------------------
// Complete an activity
// ---------------------------------------------------------------------------

/** Checks a written answer: long enough, enough words, and not one character repeated. */
function checkWrittenAnswer(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (text.length < ASSIGNMENT_MIN_CHARACTERS) throw rejectEvidence('ANSWER_TOO_SHORT', `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.`, 'text');
  if (words.length < 20 || new Set(text.toLowerCase().replace(/\s/g, '')).size < 10) {
    throw rejectEvidence('ANSWER_NOT_VALID', 'Write a real answer in full sentences.', 'text');
  }
}

/** The lesson and video checks (no database writes). */
function checkWatchOrRead(activity, row, evidence, openMs) {
  if (activity.type === ACTIVITY_TYPES.LESSON) {
    // A lesson: open long enough on the server's clock, and read to the end.
    if (openMs + TIMER_TOLERANCE_MS < MIN_READING_SECONDS * 1000) throw rejectEvidence('READING_TOO_SHORT', `Read the lesson for at least ${MIN_READING_SECONDS} seconds.`);
    if (evidence.reachedEnd !== true) throw rejectEvidence('READING_NOT_FINISHED', 'Scroll to the end of the lesson first.');
    if (activity.videoUrl && !row.videoOpenedAt) throw rejectEvidence('VIDEO_NOT_OPENED', 'Play or open the lesson video first.');
  } else if (activity.videoUrl) {
    // A video link: the trainee started it, and it was open for the minimum time.
    if (!row.videoOpenedAt) throw rejectEvidence('VIDEO_NOT_OPENED', 'Play or open the video first.');
    if (openMs + TIMER_TOLERANCE_MS < MIN_READING_SECONDS * 1000) throw rejectEvidence('VIDEO_NOT_WATCHED', 'Watch the video before you mark it complete.');
  } else {
    // An uploaded video: the SERVER's count from the heartbeats (the browser's number is not used),
    // and the activity open at least that long.
    const needed = neededSecondsOf(activity);
    const watched = row.watchedSeconds ?? 0;
    if (watched + TIMER_TOLERANCE_MS / 1000 < needed || openMs + TIMER_TOLERANCE_MS < needed * 1000) {
      throw rejectEvidence('VIDEO_NOT_WATCHED', `Watch at least ${Math.round(VIDEO_WATCH_RATIO * 100)}% of the video.`);
    }
  }
}

/** Grades a quiz: { answers (saved), score, results, shortAnswers }. 422 QUIZ_INCOMPLETE first. */
function gradeQuiz(activity, rawAnswers = {}) {
  const isShort = (question) => question.kind === QUESTION_KINDS.SHORT_ANSWER;
  const answers = rawAnswers ?? {};
  const unanswered = activity.questions.find((question) =>
    isShort(question) ? String(answers[question.id] ?? '').trim().length < SHORT_ANSWER_MIN_CHARACTERS : !Number.isInteger(answers[question.id]),
  );
  if (unanswered) {
    throw rejectEvidence(
      'QUIZ_INCOMPLETE',
      isShort(unanswered) ? 'Answer every question (short answers need 10 characters or more).' : 'Answer every question.',
      unanswered.id,
    );
  }
  const marked = activity.questions.filter((question) => !isShort(question));
  const results = marked.map((question) => ({ questionId: question.id, correct: answers[question.id] === question.answerIndex }));
  const score = results.length === 0 ? null : Math.round((results.filter((result) => result.correct).length / results.length) * 100);
  // Only the answers to this quiz's questions are saved (unknown keys are dropped).
  const saved = Object.fromEntries(activity.questions.map((question) => [question.id, isShort(question) ? String(answers[question.id]).trim() : answers[question.id]]));
  const shortAnswers = Object.fromEntries(activity.questions.filter(isShort).map((question) => [question.id, String(answers[question.id]).trim()]));
  return { saved, score, results, shortAnswers, hasShort: activity.questions.some(isShort) };
}

/** The hand-in of an assignment or a practical task, checked: { text, link, fileId }. */
async function checkHandIn(user, activity, evidence) {
  const formats = activity.formats?.length ? activity.formats : [SUBMISSION_FORMATS.TEXT];
  const text = formats.includes(SUBMISSION_FORMATS.TEXT) ? String(evidence.text ?? '').trim() : '';
  const link = formats.includes(SUBMISSION_FORMATS.LINK) ? String(evidence.link ?? '').trim() : '';
  const fileId = formats.includes(SUBMISSION_FORMATS.FILE) ? (evidence.fileId ?? null) : null;
  if (!text && !link && !fileId) {
    const textOnly = formats.length === 1 && formats[0] === SUBMISSION_FORMATS.TEXT;
    throw rejectEvidence('SUBMISSION_EMPTY', textOnly ? `Write at least ${ASSIGNMENT_MIN_CHARACTERS} characters.` : 'Hand in your work: write an answer, add a link or upload a file.', formats[0]);
  }
  if (text) checkWrittenAnswer(text);
  if (link && !/^https?:\/\/\S+\.\S+/.test(link)) throw rejectEvidence('LINK_NOT_VALID', 'Enter a full link that starts with https://.', 'link');
  if (fileId) {
    // A ready "file" upload of this trainee.
    const file = mongoose.isValidObjectId(fileId) ? await files.findFile(fileId) : null;
    if (!file || file.status !== FILE_STATUS.READY || file.kind !== 'file' || String(file.uploadedById) !== String(user._id)) {
      throw rejectEvidence('FILE_NOT_VALID', 'Upload the file again.', 'file');
    }
  }
  return { text: text || null, link: link || null, fileId: fileId || null };
}

/**
 * POST /activities/:activityId/complete  Body: the evidence (by type)
 *   lesson:                { reachedEnd: true }
 *   video link:            {} (the video-opened call and the server's clock are the evidence)
 *   uploaded video:        {} (the server's heartbeat count is the evidence; watchedSeconds is ignored)
 *   quiz:                  { answers: { q1: 0, q2: 3, q3: 'A short answer ...' } }
 *   assignment, practical: { text, link, fileId } in the formats the activity allows (at least one)
 * 200: { passed, score, results, submission, xpAwarded, learning, newAchievements, stageUp, courseCompleted }
 *      (a failed quiz: passed false, attempts, no credit)
 * 403 NOT_ENROLLED, COURSE_LOCKED, COURSE_COMPLETED   409 ACTIVITY_LOCKED, ALREADY_COMPLETED, NOT_STARTED,
 * NO_ATTEMPTS_LEFT, PROGRESS_CHANGED   422 the evidence is not enough
 */
async function completeActivity(user, activityId, evidence = {}) {
  const activity = await findActivity(activityId, { withAnswers: true });
  const enrollment = await requireOpenEnrollment(user, activity.courseId);
  const course = await findCourse(activity.courseId);
  const [{ activities }, progress] = await Promise.all([progressStore.outlineOf(course._id), progressStore.progressOf(user._id, course._id)]);
  const status = statusIn(activity, activities, progress, enrollment);
  if (status === ACTIVITY_STATUS.COMPLETED) throw alreadyCompleted();
  if (status === ACTIVITY_STATUS.LOCKED) throw activityLocked();
  const row = progress.get(String(activity._id));
  if (!row?.startedAt) throw new ApiError({ status: 409, code: 'NOT_STARTED', message: 'Open the activity before you complete it.' });
  const now = new Date();
  const openMs = now - new Date(row.startedAt);

  let score = null;
  let results = null;
  // What to save in the transaction.
  let quizTry = null;
  let handIn = null;

  if (activity.type === ACTIVITY_TYPES.LESSON || activity.type === ACTIVITY_TYPES.VIDEO) {
    checkWatchOrRead(activity, row, evidence, openMs);
  } else if (activity.type === ACTIVITY_TYPES.QUIZ) {
    // Every question answered first, so an incomplete form does not use a try.
    const graded = gradeQuiz(activity, evidence.answers);
    const rule = await attempts.requireAttemptLeft(user._id, activity);
    ({ score, results } = graded);
    const passPercent = activity.passPercent ?? QUIZ_PASS_PERCENT;
    const passed = score === null || score >= passPercent;
    quizTry = { userId: user._id, courseId: course._id, activityId: activity._id, attempt: rule.used + 1, answers: graded.saved, score, passed, courseVersion: courseVersionOf(course) };
    if (!passed) {
      // Below the pass mark: the graded try counts against the limit; no credit.
      try {
        await QuizAttempt.create(quizTry);
      } catch (error) {
        if (isDuplicate(error)) throw progressChanged();
        throw error;
      }
      return {
        passed: false,
        score,
        // No right/wrong mark per question after a failed try (security audit 2026-12-15, finding H-2):
        // with unlimited tries the marks let a trainee find every answer by trial in a few tries.
        results: null,
        attempts: await attempts.attemptInfo(user._id, activity),
        xpAwarded: 0,
        learning: null,
        newAchievements: [],
        stageUp: null,
        courseCompleted: false,
      };
    }
    if (graded.hasShort) handIn = { answers: graded.shortAnswers, autoScore: score };
  } else if (REVIEWED_TYPES.includes(activity.type)) {
    await attempts.requireAttemptLeft(user._id, activity);
    handIn = await checkHandIn(user, activity, evidence);
  }

  const before = await buildLearning(user, course, enrollment);
  const xpAwarded = ACTIVITY_XP[activity.type] + (score === 100 ? PERFECT_QUIZ_BONUS_XP : 0);
  let submissionRow = null;
  try {
    await mongoose.connection.transaction(async () => {
      if (quizTry) await QuizAttempt.create([quizTry], { ordered: true });
      if (handIn) submissionRow = await submissions.recordSubmission({ user, activity, ...handIn, courseVersion: courseVersionOf(course), now });
      // Only a row that is still not complete: a second request at the same moment gets 409.
      const { modifiedCount } = await ActivityProgress.updateOne(
        { userId: user._id, activityId: activity._id, completedAt: null },
        { $set: { completedAt: now, score, xp: xpAwarded, submissionId: submissionRow?._id ?? null } },
      );
      if (modifiedCount !== 1) throw alreadyCompleted();
      await progressStore.syncEnrollment(user._id, course._id);
    });
  } catch (error) {
    if (isDuplicate(error)) throw progressChanged();
    throw error;
  }

  const fresh = await Enrollment.findById(enrollment._id).lean();
  const learning = await buildLearning(user, course, fresh);
  const earnedBefore = new Set(before.achievements.filter((badge) => badge.earned).map((badge) => badge.id));
  return {
    passed: true,
    score,
    results,
    submission: submissionRow ? await submissions.latestSubmissionOf(user._id, activity._id) : null,
    xpAwarded,
    learning,
    newAchievements: learning.achievements.filter((badge) => badge.earned && !earnedBefore.has(badge.id)),
    stageUp: learning.progress.stage.level > before.progress.stage.level ? learning.progress.stage : null,
    courseCompleted: learning.progress.isCompleted && !before.progress.isCompleted,
  };
}

// ---------------------------------------------------------------------------
// Demo reset
// ---------------------------------------------------------------------------

/**
 * POST /courses/:courseId/progress/reset: demo only (decision 2026-12-13), back to no progress.
 * Removes the user's progress, quiz tries and hand-ins of this course, clears the enrollment's
 * progress and takes back the certificate, in one transaction. Extra attempts from staff stay.
 * In production the route does not exist (404), and this function refuses too.
 * 200: the learning state.  403 NOT_ENROLLED, COURSE_LOCKED.  404 COURSE_NOT_FOUND, NOT_FOUND (production).
 */
async function resetCourseProgress(user, courseId) {
  if (env.NODE_ENV === 'production') throw new ApiError({ status: 404, code: 'NOT_FOUND', message: 'This action does not exist.' });
  const course = await findCourse(courseId);
  const enrollment = await requireEnrollment(user, course._id);
  const filter = { userId: user._id, courseId: course._id };
  const handInFiles = (await Submission.find({ ...filter, fileId: mongoose.trusted({ $ne: null }) }).select('fileId').lean()).map((row) => row.fileId);
  await mongoose.connection.transaction(async () => {
    await ActivityProgress.deleteMany(filter);
    await QuizAttempt.deleteMany(filter);
    await Submission.deleteMany(filter);
    await Certificate.deleteMany({ enrollmentId: enrollment._id });
    await Enrollment.updateOne(
      { _id: enrollment._id },
      { $set: { completedLessonCount: 0, startedAt: null, completedAt: null, lastActivityAt: null, quizScore: null, awaitingReview: false } },
    );
  });
  if (handInFiles.length > 0) await files.releaseFiles(handInFiles);
  return buildLearning(user, course, await Enrollment.findById(enrollment._id).lean());
}

module.exports = {
  getCourseLearning,
  openActivity,
  markVideoOpened,
  recordVideoProgress,
  completeActivity,
  resetCourseProgress,
  ASSIGN_REQUEST_TEXT,
  buildLearning,
};
