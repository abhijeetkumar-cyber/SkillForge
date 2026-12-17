/**
 * Phase 7: hand-ins and reviews (/api/submissions, /api/users/me/submissions), the completion
 * with its certificate, the "submission reviewed" email, decision D8 (admins review; the trainee's
 * manager reviews too since 2026-12-15), the
 * hand-in file rule, and the pages that read progress: the profile, the trainee dashboard,
 * the course page's certificate and the staff list's pending reviews.
 */

const { createApp } = require('../src/app');
const { Enrollment, Certificate, Submission } = require('../src/models');
const { startTestDb, clearTestDb, stopTestDb } = require('./helpers/testDb');
const { makeOrg, makeUser, loginAs, waitFor, outbox, lastEmailTo } = require('./helpers/factories');
const { uploadFile } = require('./helpers/files');
const L = require('./helpers/learning');

let app;
let org;
let trainer;
let trainee;
let lab;

beforeAll(startTestDb);
beforeEach(async () => {
  await clearTestDb();
  outbox.length = 0;
  app = createApp();
  org = await makeOrg();
  trainer = await loginAs(app, org.trainer);
  lab = await L.makeLab(app, trainer);
  const manager = await loginAs(app, org.manager);
  await manager.post(`/api/users/${org.trainee._id}/enrollments`).send({ courseId: lab.courseId }).expect(201);
  trainee = await loginAs(app, org.trainee);
});
afterAll(stopTestDb);

/** The trainee hands in the assignment; returns the submission id. */
async function handIn(evidence = { text: L.GOOD_ANSWER }) {
  const { body } = await L.complete(trainee, lab.assignmentId, evidence).expect(200);
  return body.submission.id;
}
const review = (agent, id, body) => agent.post(`/api/submissions/${id}/review`).send(body);

describe('handing in work', () => {
  test('the server checks the hand-in; the work counts for the order at once and waits for review', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    const { body: opened } = await L.open(trainee, lab.assignmentId).expect(200);
    expect(opened.activity).toMatchObject({ type: 'assignment', formats: ['text', 'file'], marks: 10, totalMarks: 10, dueAt: expect.any(String) });
    expect(opened.attempts).toEqual({ used: 0, max: null, left: null, retakeAllowed: true, extra: 0, canAttempt: true });

    expect((await L.complete(trainee, lab.assignmentId, {}).expect(422)).body.error).toMatchObject({ code: 'SUBMISSION_EMPTY', field: 'text' });
    expect((await L.complete(trainee, lab.assignmentId, { text: 'Too short.' }).expect(422)).body.error).toEqual({
      code: 'ANSWER_TOO_SHORT',
      message: 'Write at least 120 characters.',
      field: 'text',
    });
    expect((await L.complete(trainee, lab.assignmentId, { text: 'a '.repeat(80) }).expect(422)).body.error.code).toBe('ANSWER_NOT_VALID');
    expect((await L.complete(trainee, lab.assignmentId, { text: 'x'.repeat(5001) }).expect(422)).body.error).toMatchObject({ field: 'text', message: 'Use 5000 characters or fewer.' });
    // A file the trainee did not upload.
    const foreign = await uploadFile(app, trainer, { kind: 'file', name: 'answer.pdf' });
    expect((await L.complete(trainee, lab.assignmentId, { fileId: foreign.id }).expect(422)).body.error).toEqual({ code: 'FILE_NOT_VALID', message: 'Upload the file again.', field: 'file' });
    // A link is not a format of this assignment: it is ignored, so the hand-in is still empty.
    expect((await L.complete(trainee, lab.assignmentId, { link: 'https://github.com/rahul/demo' }).expect(422)).body.error.code).toBe('SUBMISSION_EMPTY');

    const file = await uploadFile(app, trainee, { kind: 'file', name: 'answer.pdf' });
    const { body: done } = await L.complete(trainee, lab.assignmentId, { text: L.GOOD_ANSWER, fileId: file.id }).expect(200);
    expect(done).toMatchObject({ passed: true, xpAwarded: 150, courseCompleted: false, submission: { attempt: 1, status: 'pending', maxMarks: 10, marks: null, reviewedBy: null } });
    expect(done.learning.progress).toMatchObject({ completedCount: 4, isCompleted: false, awaitingReview: true, pendingReviewCount: 1 });
    expect(done.learning.chapters[1].activities[1]).toMatchObject({ status: 'completed', review: 'pending' });
    expect(await Enrollment.findOne({ userId: org.trainee._id }).lean()).toMatchObject({ completedLessonCount: 4, completedAt: null, awaitingReview: true });

    // The hand-in file opens for the reviewers and the manager, not for another trainer.
    await trainer.get(`/api/files/${file.id}/url`).expect(200);
    await (await loginAs(app, org.manager)).get(`/api/files/${file.id}/url`).expect(200);
    await (await loginAs(app, org.otherTrainer)).get(`/api/files/${file.id}/url`).expect(404);

    // The trainee's own list.
    const { body: mine } = await trainee.get('/api/users/me/submissions').expect(200);
    expect(mine.items).toEqual([
      expect.objectContaining({ id: done.submission.id, status: 'pending', attempt: 1, isLate: false, canReview: false, feedback: null, course: { id: lab.courseId, title: 'Learning Lab' } }),
    ]);
  });
});

describe('reviews', () => {
  test('returned, handed in again, passed: the course completes with its certificate; the trainee gets an email each time', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    const firstId = await handIn();

    // Who sees the queue.
    const { body: queue } = await trainer.get('/api/submissions').expect(200);
    expect(queue.summary).toEqual({ pending: 1, passed: 0, returned: 0 });
    expect(queue.items).toEqual([
      expect.objectContaining({ id: firstId, trainee: { id: String(org.trainee._id), name: 'Rahul Mehta', employeeId: expect.any(String) }, activity: { id: lab.assignmentId, title: 'Final assignment', type: 'assignment' }, canReview: true }),
    ]);
    // The trainee's manager may review the work of their own team (2026-12-15); another manager cannot see it.
    const manager = await loginAs(app, org.manager);
    expect((await manager.get('/api/submissions').expect(200)).body.items[0].canReview).toBe(true);
    expect((await manager.get(`/api/submissions/${firstId}`).expect(200)).body.permissions).toEqual({ canReview: true });
    const otherManager = await loginAs(app, org.otherManager);
    expect((await otherManager.get('/api/submissions').expect(200)).body.items).toEqual([]);
    await review(otherManager, firstId, { decision: 'passed', marks: 9 }).expect(404);
    const otherTrainer = await loginAs(app, org.otherTrainer);
    expect((await otherTrainer.get('/api/submissions').expect(200)).body.items).toEqual([]);
    await otherTrainer.get(`/api/submissions/${firstId}`).expect(404);
    await review(otherTrainer, firstId, { decision: 'passed', marks: 9 }).expect(404);
    await trainee.get('/api/submissions').expect(403);
    expect((await trainee.get(`/api/submissions/${firstId}`).expect(200)).body.permissions.canReview).toBe(false);

    // The review page.
    const { body: detail } = await trainer.get(`/api/submissions/${firstId}`).expect(200);
    expect(detail.submission).toMatchObject({ text: L.GOOD_ANSWER, link: null, file: null, answers: null });
    expect(detail.activity).toMatchObject({ title: 'Final assignment', prompt: 'Make a repository with three commits and one branch.', passPercent: 70, passMarks: 7, changedSinceSubmission: false });
    expect(detail.trainee).toMatchObject({ name: 'Rahul Mehta', department: { name: 'Engineering' } });

    // The form rules.
    expect((await review(trainer, firstId, { decision: 'maybe', marks: 5 }).expect(422)).body.error).toMatchObject({ field: 'decision', message: 'Choose Pass or Return for changes.' });
    expect((await review(trainer, firstId, { decision: 'passed', marks: 11 }).expect(422)).body.error).toEqual({ code: 'VALIDATION_ERROR', message: 'Give 10 marks or fewer.', field: 'marks' });
    expect((await review(trainer, firstId, { decision: 'passed', marks: 6 }).expect(422)).body.error).toMatchObject({
      code: 'BELOW_PASS_MARK',
      message: 'This is below the pass mark (7 of 10 marks). Return it for changes instead.',
    });
    expect((await review(trainer, firstId, { decision: 'returned', marks: 4, feedback: 'More.' }).expect(422)).body.error).toMatchObject({
      field: 'feedback',
      message: 'Tell the trainee what to change (10 characters or more).',
    });

    // Returned: the assignment is the current activity again.
    const { body: returned } = await review(trainer, firstId, { decision: 'returned', marks: '4', feedback: 'Add the branch name to your answer.' }).expect(200);
    expect(returned.submission).toMatchObject({ status: 'returned', marks: 4, feedback: 'Add the branch name to your answer.', reviewedBy: { id: String(org.trainer._id), name: 'Asha Verma' } });
    expect(returned.permissions.canReview).toBe(false);
    expect((await review(trainer, firstId, { decision: 'passed', marks: 9 }).expect(409)).body.error.code).toBe('ALREADY_REVIEWED');
    const returnedEmail = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(returnedEmail).toMatchObject({ template: 'submissionReviewed', subject: 'Changes needed: Final assignment' });
    expect(returnedEmail.text).toContain('Add the branch name to your answer.');
    expect(returnedEmail.text).toContain(`http://localhost:5173/courses/${lab.courseId}/learn/${lab.assignmentId}`);
    const { body: afterReturn } = await trainee.get(`/api/courses/${lab.courseId}/learning`).expect(200);
    expect(afterReturn.currentActivityId).toBe(lab.assignmentId);
    expect(afterReturn.progress).toMatchObject({ completedCount: 3, awaitingReview: false });
    expect(await Enrollment.findOne({ userId: org.trainee._id }).lean()).toMatchObject({ completedLessonCount: 3, awaitingReview: false });
    expect((await L.open(trainee, lab.assignmentId).expect(200)).body.submission).toMatchObject({ status: 'returned', feedback: 'Add the branch name to your answer.' });

    // Handed in again, then passed: the course is complete.
    const secondId = await handIn({ text: `${L.GOOD_ANSWER} The branch is called feature/readme.` });
    const { body: secondDetail } = await trainer.get(`/api/submissions/${secondId}`).expect(200);
    expect(secondDetail.submission.attempt).toBe(2);
    expect(secondDetail.earlierAttempts).toEqual([expect.objectContaining({ id: firstId, attempt: 1, status: 'returned', marks: 4 })]);
    await review(trainer, secondId, { decision: 'passed', marks: 9, feedback: 'Well done.' }).expect(200);
    const passedEmail = await waitFor(() => outbox.find((message) => message.subject === 'Passed: Final assignment'));
    expect(passedEmail.text).toContain('Marks: 9 of 10');

    const enrollment = await Enrollment.findOne({ userId: org.trainee._id }).lean();
    expect(enrollment).toMatchObject({ completedLessonCount: 4, awaitingReview: false, quizScore: 100 });
    expect(enrollment.completedAt).toBeInstanceOf(Date);
    const certificate = await Certificate.findOne({ enrollmentId: enrollment._id }).lean();
    expect(certificate.issuedAt.toISOString()).toBe(enrollment.completedAt.toISOString());
    // certificateValidMonths 12: it expires a year later.
    expect(certificate.expiresAt.getUTCFullYear()).toBe(certificate.issuedAt.getUTCFullYear() + 1);

    const { body: learning } = await trainee.get(`/api/courses/${lab.courseId}/learning`).expect(200);
    expect(learning.progress).toMatchObject({ isCompleted: true, completedCount: 4, percent: 100, stage: { id: 'master' } });
    expect(learning.currentActivityId).toBeNull();
    // A completed course opens for review: the lesson and the trainee's own hand-in show again,
    // no timer starts, and no new work is saved (4.86).
    const { body: reviewed } = await L.open(trainee, lab.lessonId).expect(200);
    expect(reviewed).toMatchObject({ status: 'completed', reviewOnly: true, startedAt: null });
    expect(reviewed.activity.content).toBeTruthy();
    expect((await L.open(trainee, lab.assignmentId).expect(200)).body.submission).toMatchObject({ status: 'passed', marks: 9 });
    const redo = await trainee.post(`/api/activities/${lab.lessonId}/complete`).send({ reachedEnd: true }).expect(403);
    expect(redo.body.error.code).toBe('COURSE_COMPLETED');
    const again = await trainee.post(`/api/activities/${lab.assignmentId}/complete`).send({ text: `${L.GOOD_ANSWER} Again.` }).expect(403);
    expect(again.body.error.code).toBe('COURSE_COMPLETED');
    expect(await Enrollment.countDocuments({ userId: org.trainee._id, completedAt: null })).toBe(0);
    const { body: page } = await trainee.get(`/api/courses/${lab.courseId}`).expect(200);
    expect(page.certificate).toEqual({ id: String(certificate._id), issuedAt: certificate.issuedAt.toISOString(), expiresAt: certificate.expiresAt.toISOString() });
    expect(page.permissions).toMatchObject({ isCompleted: true, canOpenActivities: true });
    expect((await trainer.get('/api/submissions?status=all').expect(200)).body.summary).toEqual({ pending: 0, passed: 1, returned: 1 });
  });

  test('decision D8: an admin reviews; two reviews at the same moment: one counts', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    const id = await handIn();
    const admin = await loginAs(app, org.admin);
    expect((await admin.get('/api/submissions').expect(200)).body.items[0].canReview).toBe(true);
    const results = await Promise.all([review(admin, id, { decision: 'passed', marks: 8 }), review(trainer, id, { decision: 'passed', marks: 9 })]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(await Certificate.countDocuments({})).toBe(1);
    expect((await Submission.findById(id).lean()).status).toBe('passed');
  });

  test('the trainee\'s manager reviews the work of their team: the course completes and the email names them', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    const id = await handIn();
    const manager = await loginAs(app, org.manager);
    const { body } = await review(manager, id, { decision: 'passed', marks: 9, feedback: 'Clear commits and a good branch name.' }).expect(200);
    expect(body.submission).toMatchObject({ status: 'passed', marks: 9, reviewedBy: { id: String(org.manager._id), name: 'Vikram Shah' } });
    expect(body.permissions.canReview).toBe(false);
    expect((await Enrollment.findOne({ userId: org.trainee._id }).lean()).completedAt).not.toBeNull();
    expect(await Certificate.countDocuments({ userId: org.trainee._id })).toBe(1);
    const email = await waitFor(() => lastEmailTo(org.trainee.email));
    expect(email).toMatchObject({ template: 'submissionReviewed', subject: 'Passed: Final assignment' });
    expect(email.text).toContain('Vikram Shah');
  });

  test('a trainer with history of reviews keeps the delete rule: reviews count as history', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    const id = await handIn();
    const helper = await makeUser({ role: 'admin', name: 'Second Admin' });
    await review(await loginAs(app, helper), id, { decision: 'passed', marks: 8 }).expect(200);
    const { body } = await (await loginAs(app, org.admin)).delete(`/api/admin/users/${helper._id}`).expect(409);
    expect(body.error.message).toContain('reviews');
  });
});

describe('the pages that read progress', () => {
  test('the profile: numbers, certificates and permissions; 404 outside the scope', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    const manager = await loginAs(app, org.manager);
    const { body } = await manager.get(`/api/users/${org.trainee._id}/profile`).expect(200);
    expect(body.user).toMatchObject({ id: String(org.trainee._id), name: 'Rahul Mehta', role: 'employee', email: org.trainee.email, department: { name: 'Engineering' }, manager: { name: 'Vikram Shah' }, trainer: { name: 'Asha Verma' } });
    expect(body.summary).toMatchObject({ total: 1, completed: 0, inProgress: 1, notStarted: 0, overdue: 0, completionPercent: 0, certificates: { valid: 0, expiringSoon: 0, expired: 0 } });
    // 90 minutes, 1 of 4 activities done.
    expect(body.summary.learningMinutes).toBe(23);
    expect(body.enrollments).toEqual([expect.objectContaining({ course: expect.objectContaining({ id: lab.courseId }), status: 'in-progress', completedLessonCount: 1, progressPercent: 25 })]);
    expect(body.certificates).toEqual([]);
    // The viewer is the trainee's manager, so the manager's name links to their own profile.
    expect(body.permissions).toEqual({ isOwnProfile: false, canViewManagerProfile: true, canAssignTrainer: true, canAssignCourse: true });
    expect((await trainer.get(`/api/users/${org.trainee._id}/profile`).expect(200)).body.permissions).toMatchObject({ canViewManagerProfile: false, canAssignTrainer: false });

    expect((await trainee.get(`/api/users/${org.trainee._id}/profile`).expect(200)).body.permissions.isOwnProfile).toBe(true);
    await (await loginAs(app, org.otherManager)).get(`/api/users/${org.trainee._id}/profile`).expect(404);
    await trainee.get(`/api/users/${org.manager._id}/profile`).expect(404);
    await trainee.get('/api/users/not-an-id/profile').expect(404);
  });

  test('the trainee dashboard: continue learning, the quiz and the work to do, then the review lists', async () => {
    await L.finishLesson(trainee, org.trainee, lab);
    const { body: home } = await trainee.get('/api/users/me/learning-home').expect(200);
    expect(home.counts).toEqual({ enrolled: 1, inProgress: 1, completed: 0, pendingAssignments: 1, upcomingAssessments: 1, awaitingReview: 0 });
    expect(home.continueLearning).toMatchObject({
      course: { id: lab.courseId, title: 'Learning Lab' },
      next: { id: lab.videoId, title: 'Watch the demo', type: 'video', typeLabel: 'Video', chapterTitle: 'Basics', isFinal: false },
      doneCount: 1,
      total: 4,
      percent: 25,
      lastPosition: { title: 'Read me', typeLabel: 'Lesson' },
      remainingMinutes: 5 + 10 + 30,
    });
    expect(home.quizzes).toEqual([expect.objectContaining({ activityId: lab.quizId, ready: false, opensAfter: 1, questionCount: 2, isFinal: true })]);
    expect(home.assignments.toDo).toEqual([expect.objectContaining({ activityId: lab.assignmentId, ready: false, opensAfter: 2 })]);
    expect(home.deadlines).toEqual([expect.objectContaining({ kind: 'assignment', activityId: lab.assignmentId, isOverdue: false })]);
    expect(home.path).toMatchObject({ total: 1, completedCount: 0, items: [expect.objectContaining({ state: 'current', progressPercent: 25 })] });
    expect(home.recentActivity.map((event) => event.kind)).toEqual(['completed', 'assigned']);

    await L.finishVideo(trainee, org.trainee, lab);
    await L.passQuiz(trainee, lab);
    await L.open(trainee, lab.assignmentId).expect(200);
    const id = await handIn();
    await review(trainer, id, { decision: 'returned', marks: 3, feedback: 'Please add more detail.' }).expect(200);
    const { body: after } = await trainee.get('/api/users/me/learning-home').expect(200);
    expect(after.assignments.toDo).toEqual([]);
    expect(after.assignments.returned).toEqual([expect.objectContaining({ id, title: 'Final assignment', feedback: 'Please add more detail.', marks: 3, maxMarks: 10 })]);
    expect(after.recentActivity[0]).toMatchObject({ kind: 'returned', score: 30 });

    await trainer.get('/api/users/me/learning-home').expect(403);
  });

  test('the staff list counts the work waiting for each trainer', async () => {
    await L.reachAssignment(trainee, org.trainee, lab);
    await handIn();
    const { body } = await (await loginAs(app, org.admin)).get('/api/workspace/staff?role=trainer').expect(200);
    const counts = Object.fromEntries(body.items.map((row) => [row.name, row.pendingReviews]));
    expect(counts).toEqual({ 'Asha Verma': 1, 'Ravi Kumar': 0 });
  });
});
