/**
 * Phase 7: course learning. GET /api/courses/:id/learning, POST /api/activities/:id/open |
 * video-opened | progress (heartbeats) | complete, quiz tries and extra attempts, the demo reset,
 * and the rules that now see real progress (the course builder, the path editor).
 */

const { createApp } = require('../src/app');
const { ActivityProgress, QuizAttempt, Enrollment, Certificate } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, loginAs } = require('./helpers/factories');
const { BASE, lessonBody } = require('./helpers/courses');
const L = require('./helpers/learning');

let app;
let org;
let trainer; // agent of org.trainer
let trainee; // agent of org.trainee
let lab;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  lab = await L.makeLab(app, trainer);
  const manager = await loginAs(app, org.manager);
  await manager.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: lab.courseId }).expect(201);
  trainee = await loginAs(app, org.trainee);
});
afterAll(stopTestDb);

const learningOf = (agent = trainee) => agent.get(`/api/courses/${lab.courseId}/learning`);
const statuses = (learning) => learning.chapters.flatMap((chapter) => chapter.activities.map((activity) => activity.status));

describe('the learning state', () => {
  test('before any work: the first activity is current, the rest locked, no badges', async () => {
    const { body } = await learningOf().expect(200);
    expect(body.course).toMatchObject({ id: lab.courseId, title: 'Learning Lab', lessonCount: 4, trainer: { id: String(org.trainer._id), name: 'Asha Verma' } });
    expect(body.trainee).toEqual({ id: String(org.trainee._id), name: 'Rahul Mehta', jobTitle: expect.any(String), avatarUrl: null });
    expect(body.chapters.map((chapter) => [chapter.title, chapter.isFinal])).toEqual([
      ['Basics', false],
      ['Final assessment', true],
    ]);
    expect(statuses(body)).toEqual(['current', 'locked', 'locked', 'locked']);
    expect(body.chapters[0].activities.map((activity) => [activity.type, activity.hasVideo, activity.xp])).toEqual([
      ['lesson', true, 50],
      ['video', true, 60],
    ]);
    expect(body.currentActivityId).toBe(lab.lessonId);
    expect(body.progress).toMatchObject({ completedCount: 0, totalCount: 4, percent: 0, xp: 0, totalXp: 50 + 60 + 100 + 50 + 150, isCompleted: false, awaitingReview: false });
    expect(body.progress.stage).toEqual({ id: 'beginner', name: 'Beginner', level: 1, fromPercent: 0 });
    expect(body.progress.nextStage).toMatchObject({ id: 'explorer', activitiesNeeded: 1 });
    expect(body.achievements.every((badge) => !badge.earned)).toBe(true);
    expect(body.nextAchievement.id).toBe('first-bite');
  });

  test('only an assigned course opens: 403 NOT_ENROLLED, 404 for a course that does not exist', async () => {
    const other = await loginAs(app, org.otherTrainee);
    const notEnrolled = await learningOf(other).expect(403);
    expect(notEnrolled.body.error).toMatchObject({ code: 'NOT_ENROLLED', message: 'Ask your trainer or manager to assign this course.' });
    await L.open(other, lab.lessonId).expect(403);
    await learningOf(trainer).expect(403);
    await trainee.get('/api/courses/64b000000000000000000000/learning').expect(404);
    await L.open(trainee, '64b000000000000000000000').expect(404);
    await L.open(trainee, 'not-an-id').expect(404);
    await require('supertest')(app).get(`/api/courses/${lab.courseId}/learning`).expect(401);
  });
  test('the learning path lock: a later course does not open until the course above it is completed', async () => {
    const { makePublishedCourse } = require('./helpers/courses');
    const git = await makePublishedCourse(trainer, { title: 'Git Basics' });
    await trainer.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: git.courseId }).expect(201);
    const lockedPage = await trainee.get(`/api/courses/${git.courseId}/learning`).expect(403);
    expect(lockedPage.body.error).toMatchObject({ code: 'COURSE_LOCKED', message: 'Complete “Learning Lab” first. This course opens after that.' });
    expect((await L.open(trainee, git.lessonId).expect(403)).body.error.code).toBe('COURSE_LOCKED');
    expect((await L.complete(trainee, git.lessonId, { reachedEnd: true }).expect(403)).body.error.code).toBe('COURSE_LOCKED');
    expect((await trainee.post(`/api/activities/${git.lessonId}/video-opened`).expect(403)).body.error.code).toBe('COURSE_LOCKED');
  });
});

describe('a lesson', () => {
  test('the server checks the reading time, the end of the page and the video link', async () => {
    const { body: opened } = await L.open(trainee, lab.lessonId).expect(200);
    expect(opened).toMatchObject({
      status: 'current',
      startedAt: expect.any(String),
      position: { index: 1, total: 4, previousId: null, nextId: lab.videoId },
      chapter: { title: 'Basics', isFinal: false },
      attempts: null,
      videoOpened: false,
      rules: { minReadingSeconds: 8, videoWatchRatio: 0.9, quizPassPercent: 70, assignmentMinCharacters: 120 },
    });
    expect(opened.activity).toMatchObject({
      type: 'lesson',
      title: 'Read me',
      xp: 50,
      videoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      videoLink: { provider: 'youtube', embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0' },
      content: expect.arrayContaining([expect.stringContaining('Git keeps the history')]),
    });

    // Too soon (the server's clock started at "open").
    const tooSoon = await L.complete(trainee, lab.lessonId, { reachedEnd: true }).expect(422);
    expect(tooSoon.body.error).toMatchObject({ code: 'READING_TOO_SHORT', message: 'Read the lesson for at least 8 seconds.' });
    // A second open does not restart the timer.
    const { body: again } = await L.open(trainee, lab.lessonId).expect(200);
    expect(again.startedAt).toBe(opened.startedAt);
    await L.rewind(org.trainee, lab.lessonId, 30);
    expect((await L.complete(trainee, lab.lessonId, {}).expect(422)).body.error.code).toBe('READING_NOT_FINISHED');
    expect((await L.complete(trainee, lab.lessonId, { reachedEnd: true }).expect(422)).body.error.code).toBe('VIDEO_NOT_OPENED');
    await trainee.post(`/api/activities/${lab.lessonId}/video-opened`).expect(200, { videoOpened: true });

    const { body: done } = await L.complete(trainee, lab.lessonId, { reachedEnd: true }).expect(200);
    expect(done).toMatchObject({ passed: true, score: null, results: null, submission: null, xpAwarded: 50, stageUp: { id: 'explorer' }, courseCompleted: false });
    expect(done.newAchievements.map((badge) => badge.id)).toEqual(['first-bite']);
    expect(statuses(done.learning)).toEqual(['completed', 'current', 'locked', 'locked']);
    expect(done.learning.progress).toMatchObject({ completedCount: 1, percent: 25, xp: 50 });

    // The enrollment keeps the summary every list reads.
    const enrollment = await Enrollment.findOne({ userId: org.trainee._id }).lean();
    expect(enrollment).toMatchObject({ completedLessonCount: 1, completedAt: null, awaitingReview: false });
    expect(enrollment.startedAt).toBeInstanceOf(Date);
    expect(enrollment.lastActivityAt).toBeInstanceOf(Date);

    // Done once only; a completed lesson opens for review without a timer.
    expect((await L.complete(trainee, lab.lessonId, { reachedEnd: true }).expect(409)).body.error.code).toBe('ALREADY_COMPLETED');
    expect((await L.open(trainee, lab.lessonId).expect(200)).body).toMatchObject({ status: 'completed', startedAt: null });
  });

  test('the order inside a course: a locked activity does not open; an activity must be opened before it completes', async () => {
    const locked = await L.open(trainee, lab.quizId).expect(409);
    expect(locked.body.error).toEqual({ code: 'ACTIVITY_LOCKED', message: 'Finish the activities before this one first.', field: null });
    expect((await L.complete(trainee, lab.quizId, { answers: {} }).expect(409)).body.error.code).toBe('ACTIVITY_LOCKED');
    expect((await L.complete(trainee, lab.lessonId, { reachedEnd: true }).expect(409)).body.error.code).toBe('NOT_STARTED');
    // A lesson has no video file; video-opened needs a link.
    expect((await L.beat(trainee, lab.lessonId).expect(422)).body.error.code).toBe('NO_VIDEO_FILE');
    expect((await trainee.post(`/api/activities/${lab.videoId}/video-opened`).expect(422)).body.error.code).toBe('NO_VIDEO_LINK');
    // Unknown fields in the evidence are refused.
    expect((await L.complete(trainee, lab.lessonId, { reachedEnd: true, extra: 1 }).expect(422)).body.error).toMatchObject({ field: 'extra' });
  });

  test('two completions at the same moment: one counts', async () => {
    await L.open(trainee, lab.lessonId).expect(200);
    await L.rewind(org.trainee, lab.lessonId, 30);
    await trainee.post(`/api/activities/${lab.lessonId}/video-opened`).expect(200);
    const results = await Promise.all([L.complete(trainee, lab.lessonId, { reachedEnd: true }), L.complete(trainee, lab.lessonId, { reachedEnd: true })]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect((await Enrollment.findOne({ userId: org.trainee._id }).lean()).completedLessonCount).toBe(1);
  });
});

describe('an uploaded video: the server counts the watch time from heartbeats', () => {
  test('each beat adds the time since the last beat, at most 10 seconds; the browser number is not used', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    expect((await L.beat(trainee, lab.videoId).expect(409)).body.error.code).toBe('NOT_STARTED');
    const { body: opened } = await L.open(trainee, lab.videoId).expect(200);
    expect(opened.activity).toMatchObject({ type: 'video', durationSeconds: 20, videoUrl: null, videoFile: { id: lab.videoFileId, name: 'demo.mp4', mimeType: 'video/mp4' } });
    expect(opened.watchedSeconds).toBe(0);

    // The first beat starts the clock.
    expect((await L.beat(trainee, lab.videoId).expect(200)).body).toEqual({ watchedSeconds: 0, neededSeconds: 18, durationSeconds: 20 });
    // A minute later: one beat adds 10 seconds, not 60.
    await L.rewind(org.trainee, lab.videoId, 60);
    expect((await L.beat(trainee, lab.videoId, { paused: true }).expect(200)).body.watchedSeconds).toBe(10);
    // Paused: the next beat starts the clock again and adds nothing.
    await L.rewind(org.trainee, lab.videoId, 60);
    expect((await L.beat(trainee, lab.videoId).expect(200)).body.watchedSeconds).toBe(10);

    // The browser says it watched it all: refused, the server counted 10 of the 18 seconds needed.
    const notYet = await L.complete(trainee, lab.videoId, { watchedSeconds: 20 }).expect(422);
    expect(notYet.body.error).toMatchObject({ code: 'VIDEO_NOT_WATCHED', message: 'Watch at least 90% of the video.' });

    // Two more beats: the count stops at the video's length.
    await L.rewind(org.trainee, lab.videoId, 9);
    expect((await L.beat(trainee, lab.videoId).expect(200)).body.watchedSeconds).toBeGreaterThanOrEqual(19);
    await L.rewind(org.trainee, lab.videoId, 9);
    expect((await L.beat(trainee, lab.videoId).expect(200)).body.watchedSeconds).toBe(20);
    expect((await L.open(trainee, lab.videoId).expect(200)).body.watchedSeconds).toBe(20);
    const { body: done } = await L.complete(trainee, lab.videoId, {}).expect(200);
    expect(done).toMatchObject({ passed: true, xpAwarded: 60 });
    // Beats after the completion change nothing.
    expect((await L.beat(trainee, lab.videoId).expect(200)).body.watchedSeconds).toBe(20);
  });
});

describe('a quiz', () => {
  test('graded on the server against a key the browser never gets; the tries count; staff give one more try', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    await L.finishVideo(trainee, org.trainee, lab);
    const opened = await L.open(trainee, lab.quizId).expect(200);
    expect(JSON.stringify(opened.body)).not.toContain('answerIndex');
    expect(opened.body.attempts).toEqual({ used: 0, max: 2, left: 2, retakeAllowed: true, extra: 0, canAttempt: true });
    expect(opened.body.activity).toMatchObject({ type: 'quiz', questionCount: 2, totalMarks: 2, passPercent: 70, maxAttempts: 2, isFinal: true });
    const [first, second] = opened.body.activity.questions.map((question) => question.id);

    // An incomplete form does not use a try.
    const incomplete = await L.complete(trainee, lab.quizId, { answers: { [first]: 0 } }).expect(422);
    expect(incomplete.body.error).toEqual({ code: 'QUIZ_INCOMPLETE', message: 'Answer every question.', field: second });
    // Wrong twice: no credit, and the tries are used up.
    const wrong = { answers: { [first]: 1, [second]: 1 } };
    const { body: failed } = await L.complete(trainee, lab.quizId, wrong).expect(200);
    expect(failed).toMatchObject({ passed: false, score: 0, xpAwarded: 0, learning: null, attempts: { used: 1, left: 1 } });
    // Security audit 2026-12-15 (H-2): a failed try gives only the score, never a mark per question,
    // so the answers cannot be found by trial.
    expect(failed.results).toBeNull();
    await L.complete(trainee, lab.quizId, wrong).expect(200);
    const noTries = await L.complete(trainee, lab.quizId, wrong).expect(409);
    expect(noTries.body.error).toMatchObject({ code: 'NO_ATTEMPTS_LEFT', message: 'You used all 2 attempts. Ask your trainer for another attempt.' });
    expect((await L.open(trainee, lab.quizId).expect(200)).body.lastAttempt).toMatchObject({ score: 0, passed: false });

    // Staff see the locked assessment.
    const { body: locked } = await trainer.get(`/api/users/${org.trainee._id}/locked-assessments`).expect(200);
    expect(locked.items).toEqual([
      { activity: { id: lab.quizId, title: 'Final quiz', type: 'quiz', typeLabel: 'Quiz' }, course: { id: lab.courseId, title: 'Learning Lab' }, used: 2, max: 2, extra: 0, canGrant: true },
    ]);
    await trainee.get(`/api/users/${org.trainee._id}/locked-assessments`).expect(403);
    await (await loginAs(app, org.otherTrainer)).get(`/api/users/${org.trainee._id}/locked-assessments`).expect(404);

    // One more try, with a note.
    const grantUrl = `/api/users/${org.trainee._id}/assessments/${lab.quizId}/attempts`;
    expect((await trainer.post(grantUrl).send({ note: 'x'.repeat(301) }).expect(422)).body.error).toMatchObject({ field: 'note', message: 'Use 300 characters or fewer.' });
    await (await loginAs(app, org.otherManager)).post(grantUrl).send({}).expect(404);
    const { body: granted } = await trainer.post(grantUrl).send({ note: ' Read chapter 1 again. ' }).expect(201);
    expect(granted).toEqual({ activityId: lab.quizId, max: 3, left: 1, grantedBy: 'Asha Verma' });
    const twice = await trainer.post(grantUrl).send({}).expect(409);
    expect(twice.body.error).toMatchObject({ code: 'ATTEMPTS_LEFT', message: 'Rahul Mehta can still try this assessment.' });

    // Right this time: 100%, the XP bonus and the "Quiz ace" badge.
    const { body: passed } = await L.complete(trainee, lab.quizId, { answers: { [first]: 0, [second]: 0 } }).expect(200);
    expect(passed).toMatchObject({ passed: true, score: 100, xpAwarded: 150, submission: null });
    expect(passed.newAchievements.map((badge) => badge.id)).toEqual(expect.arrayContaining(['quiz-ace']));
    expect(await QuizAttempt.countDocuments({ userId: org.trainee._id })).toBe(3);
    expect((await trainer.get(`/api/users/${org.trainee._id}/locked-assessments`).expect(200)).body.items).toEqual([]);
  });

  test('a quiz with short answers: passed for the order, then the trainer marks the short answers', async () => {
    // The default helper course (lesson, quiz with a short answer, assignment), given by the
    // other trainer to their own trainee (who has no other course, so nothing locks it).
    const { makePublishedCourse } = require('./helpers/courses');
    const git = await makePublishedCourse(trainer, { title: 'Git Basics' });
    await (await loginAs(app, org.otherTrainer)).post(`/api/users/${org.otherTrainee._id}/enrollments`).send({ courseId: git.courseId }).expect(201);
    const sara = await loginAs(app, org.otherTrainee);
    await L.open(sara, git.lessonId).expect(200);
    await L.rewind(org.otherTrainee, git.lessonId, 30);
    await L.complete(sara, git.lessonId, { reachedEnd: true }).expect(200);
    const { body: quiz } = await L.open(sara, git.quizId).expect(200);
    const [mc, tf, short] = quiz.activity.questions;
    expect(short.kind).toBe('short-answer');
    const tooShort = await L.complete(sara, git.quizId, { answers: { [mc.id]: 0, [tf.id]: 0, [short.id]: 'short' } }).expect(422);
    expect(tooShort.body.error).toMatchObject({ code: 'QUIZ_INCOMPLETE', field: short.id, message: 'Answer every question (short answers need 10 characters or more).' });

    const { body: done } = await L.complete(sara, git.quizId, { answers: { [mc.id]: 0, [tf.id]: 0, [short.id]: '  A branch is a pointer to a commit.  ' } }).expect(200);
    expect(done).toMatchObject({ passed: true, score: 100, submission: { attempt: 1, status: 'pending', maxMarks: 1 } });

    // The trainer of the course sees the short answer with the guidance; 0 marks gives 67%: below the pass mark.
    const { body: queue } = await trainer.get('/api/submissions').expect(200);
    const item = queue.items.find((row) => row.activity.id === git.quizId);
    const { body: detail } = await trainer.get(`/api/submissions/${item.id}`).expect(200);
    expect(detail.submission.answers).toEqual([{ questionId: short.id, question: 'Explain what a branch is.', guidance: 'Mentions a pointer to a commit.', answer: 'A branch is a pointer to a commit.' }]);
    expect(detail.submission.autoScore).toBe(100);
    const below = await trainer.post(`/api/submissions/${item.id}/review`).send({ decision: 'passed', marks: 0, feedback: '' }).expect(422);
    expect(below.body.error).toMatchObject({ code: 'BELOW_PASS_MARK', message: 'This is below the pass mark (70%). Return it for changes instead.' });
    await trainer.post(`/api/submissions/${item.id}/review`).send({ decision: 'passed', marks: '1', feedback: 'Good.' }).expect(200);
    const row = await ActivityProgress.findOne({ userId: org.otherTrainee._id, activityId: git.quizId }).lean();
    expect(row.score).toBe(100);
  });
});

describe('the demo reset (never in production)', () => {
  test('removes the progress, the tries, the hand-ins and the certificate of that course', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    await L.complete(trainee, lab.assignmentId, { text: L.GOOD_ANSWER }).expect(200);
    await QuizAttempt.create({ userId: org.trainee._id, courseId: lab.courseId, activityId: lab.quizId, attempt: 9, passed: false });
    const { body } = await trainee.post(`/api/courses/${lab.courseId}/progress/reset`).expect(200);
    expect(body.progress).toMatchObject({ completedCount: 0, isCompleted: false });
    expect(statuses(body)).toEqual(['current', 'locked', 'locked', 'locked']);
    expect(await ActivityProgress.countDocuments({ userId: org.trainee._id })).toBe(0);
    expect(await QuizAttempt.countDocuments({ userId: org.trainee._id })).toBe(0);
    expect(await Certificate.countDocuments({})).toBe(0);
    expect(await Enrollment.findOne({ userId: org.trainee._id }).lean()).toMatchObject({ completedLessonCount: 0, startedAt: null, awaitingReview: false });
    expect((await trainee.get('/api/users/me/submissions').expect(200)).body.items).toEqual([]);
    // Only for a course the user has.
    await (await loginAs(app, org.otherTrainee)).post(`/api/courses/${lab.courseId}/progress/reset`).expect(403);
  });
});

describe('the rules that now see real progress', () => {
  test('the course builder: a completed activity cannot be removed; a new version rechecks the trainees', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    const removed = await trainer.delete(`${BASE}/${lab.courseId}/activities/${lab.lessonId}`).expect(409);
    expect(removed.body.error.code).toBe('ACTIVITY_IN_USE');
    const { body: builder } = await trainer.get(`${BASE}/${lab.courseId}`).expect(200);
    const lesson = builder.modules.flatMap((module) => module.activities).find((activity) => activity.id === lab.lessonId);
    expect(lesson.usage).toEqual({ completedCount: 1, submissionCount: 0 });

    // A new lesson: the trainee's numbers follow the new version (1 of 5).
    await trainer.post(`${BASE}/${lab.courseId}/modules/${lab.moduleId}/activities`).send(lessonBody({ title: 'One more page' })).expect(201);
    await trainer.post(`${BASE}/${lab.courseId}/publish`).expect(200);
    const { body: learning } = await learningOf().expect(200);
    expect(learning.progress).toMatchObject({ completedCount: 1, totalCount: 5, percent: 20 });
    const { body: catalogue } = await trainee.get(`/api/courses/${lab.courseId}`).expect(200);
    expect(catalogue.enrollment).toMatchObject({ completedLessonCount: 1, progressPercent: 20, status: 'in-progress' });
  });

  test('the path editor: a course with a graded quiz try is started and cannot be removed', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    await L.finishVideo(trainee, org.trainee, lab);
    // Back to no lessons done, but one failed quiz try stays.
    await ActivityProgress.updateMany({ userId: org.trainee._id }, { $set: { completedAt: null } });
    await Enrollment.updateOne({ userId: org.trainee._id }, { $set: { completedLessonCount: 0 } });
    await QuizAttempt.create({ userId: org.trainee._id, courseId: lab.courseId, activityId: lab.quizId, attempt: 1, passed: false, score: 0 });
    const { body: path } = await trainer.get(`/api/users/${org.trainee._id}/learning-path`).expect(200);
    expect(path.entries.find((entry) => entry.courseId === lab.courseId).canRemove).toBe(false);
  });
});
