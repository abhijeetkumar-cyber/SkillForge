// The review states and the question kinds.
import { QUESTION_KINDS, REVIEW_STATUS } from '@/constants/courses';
// The activity kinds and the default pass mark.
import { ACTIVITY_TYPES, QUIZ_PASS_PERCENT } from '@/constants/learning';
// The role values.
import { ROLES } from '@/constants/roles';
// The tables.
import { courseActivities } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments } from '@/data/enrollments';
import { saveSubmissions, submissions } from '@/data/submissions';
import { users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The "Review Submission" form schema (checked again here).
import { reviewSchema } from '@/schemas/submissionSchemas';
// The access rules.
import { canViewProfile, requireRole } from '@/services/accessRules';
// The progress store: return work (remove the completion), set a quiz score, recheck the enrollment.
import { removeCompletion, setCompletionScore, syncPair } from '@/services/activityProgressStore';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The browser file store: a hand-in file opens for the people who review it.
import { findFile, registerFileAccess } from '@/services/fileStorageService';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// Check a body with a schema, or throw 422.
import { parseBody } from '@/services/validate';

/*
 * Mock of the submissions API (Phase 2: Express + Prisma):
 *   GET  /api/submissions?status=&courseId=&traineeId=   listSubmissions(filters)
 *   GET  /api/submissions/:id                            getSubmission(id)
 *   POST /api/submissions/:id/review                     reviewSubmission(id, { decision, marks, feedback })
 *   GET  /api/users/me/submissions                       listMySubmissions()
 *
 * A trainee hands in an assignment, a practical task, or a quiz with short answers
 * (courseLearningService.completeActivity calls recordSubmission). The work counts as done for the
 * order of the course at once, so the trainee can go on. The course is completed only when every
 * piece of work passed. A returned piece becomes the trainee's current activity again.
 *
 * Who reviews: the trainer of the course, or the trainee's own trainer.
 * Who sees: the reviewers, admins, and the trainee's manager (read only), and the trainee.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 300;

/** The course, activity and trainee of a submission. */
function partsOf(submission) {
  return {
    course: courses.find((course) => course.id === submission.courseId) ?? null,
    activity: courseActivities.find((activity) => activity.id === submission.activityId) ?? null,
    trainee: users.find((person) => person.id === submission.userId) ?? null,
  };
}

/** true when the user may review this work: the trainer of the course, or the trainee's trainer. */
function canReview(user, submission) {
  if (user.role !== ROLES.TRAINER) return false;
  const { course, trainee } = partsOf(submission);
  return course?.trainerId === user.id || trainee?.trainerId === user.id;
}

/** true when the user may see this work: the trainee, a reviewer, or anyone who may see the trainee's profile. */
function canSee(user, submission) {
  if (submission.userId === user.id || canReview(user, submission)) return true;
  const { trainee } = partsOf(submission);
  return Boolean(trainee) && user.role !== ROLES.EMPLOYEE && canViewProfile(user, trainee);
}

// A hand-in file opens for everyone who may see the submission.
registerFileAccess((user, fileId) => submissions.some((submission) => submission.fileId === fileId && canSee(user, submission)));

/** The marks needed to pass, from the activity's pass mark. */
function passMarksOf(maxMarks, passPercent) {
  return Math.ceil((maxMarks * passPercent) / 100);
}

/** The deadline of an activity for one enrollment, or null: the start (or assign) date plus dueInDays. */
export function activityDueAt(activity, enrollment) {
  if (!activity?.dueInDays || !enrollment) return null;
  const start = new Date(enrollment.startDate ?? enrollment.assignedAt ?? Date.now());
  start.setDate(start.getDate() + activity.dueInDays);
  start.setHours(23, 59, 59, 999);
  return start.toISOString();
}

/** The short form of a submission for lists. */
function toListItem(submission, viewer) {
  const { course, activity, trainee } = partsOf(submission);
  const enrollment = enrollments.find((row) => row.userId === submission.userId && row.courseId === submission.courseId);
  const dueAt = activityDueAt(activity, enrollment);
  return {
    id: submission.id,
    trainee: trainee ? { id: trainee.id, name: trainee.name, employeeId: trainee.employeeId ?? null } : null,
    course: course ? { id: course.id, title: course.title } : null,
    activity: activity ? { id: activity.id, title: activity.title, type: activity.type } : { id: submission.activityId, title: 'Deleted item', type: submission.activityType },
    attempt: submission.attempt,
    status: submission.status,
    submittedAt: submission.submittedAt,
    dueAt,
    // Handed in after the deadline.
    isLate: Boolean(dueAt) && submission.submittedAt > dueAt,
    marks: submission.marks,
    maxMarks: submission.maxMarks,
    reviewedAt: submission.reviewedAt,
    canReview: canReview(viewer, submission) && submission.status === REVIEW_STATUS.PENDING,
  };
}

/**
 * Save a hand-in. Called by courseLearningService.completeActivity (the same "request").
 * Returns the new row.
 */
export function recordSubmission({ user, activity, text = null, link = null, fileId = null, answers = null, autoScore = null }) {
  // The attempt number: one more than the trainee's earlier hand-ins of this activity.
  const attempt = submissions.filter((row) => row.userId === user.id && row.activityId === activity.id).length + 1;
  // Quiz: one mark per short-answer question. Assignment and practical task: the activity's marks (10 for older rows).
  const maxMarks =
    activity.type === ACTIVITY_TYPES.QUIZ ? activity.questions.filter((question) => question.kind === QUESTION_KINDS.SHORT_ANSWER).length : (activity.marks ?? 10);
  const row = {
    id: `sub_${crypto.randomUUID()}`,
    userId: user.id,
    courseId: activity.courseId,
    activityId: activity.id,
    activityType: activity.type,
    attempt,
    text,
    link,
    fileId,
    answers,
    autoScore,
    maxMarks,
    // A copy of what the trainee answered. The trainer may edit the activity later; the review
    // and the history still show the task and the questions as they were at hand-in.
    snapshot: {
      title: activity.title,
      prompt: activity.prompt ?? null,
      instructions: activity.instructions ?? '',
      checklist: activity.checklist ?? [],
      passPercent: activity.passPercent ?? QUIZ_PASS_PERCENT,
      questionCount: activity.questions?.length ?? 0,
      shortQuestions: (activity.questions ?? [])
        .filter((question) => question.kind === QUESTION_KINDS.SHORT_ANSWER)
        .map((question) => ({ id: question.id, text: question.text, guidance: question.guidance ?? '' })),
    },
    status: REVIEW_STATUS.PENDING,
    marks: null,
    feedback: null,
    reviewedAt: null,
    reviewedById: null,
    submittedAt: new Date().toISOString(),
  };
  submissions.push(row);
  saveSubmissions();
  return row;
}

/** The newest hand-in of a trainee for an activity, in the shape the trainee sees, or null. */
export function latestSubmissionOf(userId, activityId) {
  const rows = submissions.filter((row) => row.userId === userId && row.activityId === activityId);
  const latest = rows.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
  if (!latest) return null;
  const reviewer = users.find((person) => person.id === latest.reviewedById);
  return {
    id: latest.id,
    attempt: latest.attempt,
    status: latest.status,
    submittedAt: latest.submittedAt,
    marks: latest.marks,
    maxMarks: latest.maxMarks,
    feedback: latest.feedback,
    reviewedAt: latest.reviewedAt,
    reviewedBy: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
  };
}

/**
 * GET /api/submissions?status=pending|passed|returned|all&courseId=&traineeId=
 * Trainer: work in their courses and from their trainees. Manager: their team (read only). Admin: all.
 * 200: { items: [submission], summary: { pending, passed, returned } }
 * 403: FORBIDDEN (trainees: use listMySubmissions)
 */
export async function listSubmissions({ status = REVIEW_STATUS.PENDING, courseId = '', traineeId = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.TRAINER, ROLES.MANAGER, ROLES.ADMIN], 'You cannot see submissions.');
  const visible = submissions.filter((submission) => canSee(viewer, submission));
  const items = visible
    .filter((submission) => status === 'all' || submission.status === status)
    .filter((submission) => !courseId || submission.courseId === courseId)
    .filter((submission) => !traineeId || submission.userId === traineeId)
    // Pending work: the oldest first (it has waited longest). Reviewed work: the newest first.
    .sort((a, b) => (status === REVIEW_STATUS.PENDING ? a.submittedAt.localeCompare(b.submittedAt) : b.submittedAt.localeCompare(a.submittedAt)))
    .map((submission) => toListItem(submission, viewer));
  const count = (value) => visible.filter((submission) => submission.status === value).length;
  return { items, summary: { pending: count(REVIEW_STATUS.PENDING), passed: count(REVIEW_STATUS.PASSED), returned: count(REVIEW_STATUS.RETURNED) } };
}

/**
 * GET /api/users/me/submissions
 * The trainee's own hand-ins with the trainer's feedback, newest first.
 * 200: { items: [submission + feedback] }
 */
export async function listMySubmissions() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const items = submissions
    .filter((submission) => submission.userId === viewer.id)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    .map((submission) => ({ ...toListItem(submission, viewer), feedback: submission.feedback }));
  return { items };
}

/**
 * GET /api/submissions/:id
 * 200: { submission (with text, link, file, answers with the questions), activity (prompt, checklist,
 *        pass mark), earlierAttempts, permissions: { canReview } }
 * 404: SUBMISSION_NOT_FOUND (also when the viewer may not see it)
 */
export async function getSubmission(id) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const submission = submissions.find((row) => row.id === id);
  if (!submission || !canSee(viewer, submission)) {
    throw new ApiError({ status: 404, code: 'SUBMISSION_NOT_FOUND', message: 'This submission does not exist, or you cannot see it.' });
  }
  const { activity: current, trainee } = partsOf(submission);
  // The task as it was at hand-in (older rows have no copy: they use the activity as it is now).
  const snap = submission.snapshot;
  const activity = current ? { ...current, ...(snap ? { title: snap.title, prompt: snap.prompt, instructions: snap.instructions, checklist: snap.checklist, passPercent: snap.passPercent } : {}) } : null;
  const shortQuestions = snap?.shortQuestions ?? (current?.questions ?? []).filter((question) => question.kind === QUESTION_KINDS.SHORT_ANSWER);
  const file = submission.fileId ? findFile(submission.fileId) : null;
  const reviewer = users.find((person) => person.id === submission.reviewedById);
  const department = departments.find((row) => row.id === trainee?.departmentId);
  const passPercent = snap?.passPercent ?? activity?.passPercent ?? QUIZ_PASS_PERCENT;
  return {
    submission: {
      ...toListItem(submission, viewer),
      text: submission.text,
      link: submission.link,
      file: file ? { id: file.id, name: file.name, size: file.size, mimeType: file.mimeType } : null,
      // Quiz: each short-answer question with the trainee's answer and the marking guidance.
      answers: submission.answers
        ? shortQuestions.map((question) => ({ questionId: question.id, question: question.text, guidance: question.guidance ?? '', answer: submission.answers[question.id] ?? '' }))
        : null,
      autoScore: submission.autoScore,
      feedback: submission.feedback,
      reviewedBy: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
    },
    trainee: trainee ? { id: trainee.id, name: trainee.name, employeeId: trainee.employeeId ?? null, jobTitle: trainee.jobTitle, department: department ? { id: department.id, name: department.name } : null } : null,
    activity: activity
      ? {
          id: activity.id,
          type: activity.type,
          title: activity.title,
          prompt: activity.prompt ?? null,
          instructions: activity.instructions ?? '',
          checklist: activity.checklist ?? [],
          // true when the trainer changed the task after this hand-in (the copy above is shown).
          changedSinceSubmission: Boolean(snap && current && (snap.prompt !== (current.prompt ?? null) || snap.title !== current.title || snap.questionCount !== (current.questions?.length ?? 0))),
          passPercent,
          // The marks needed to pass.
          passMarks: passMarksOf(submission.maxMarks, passPercent),
        }
      : null,
    // The trainee's other hand-ins of this activity, newest first.
    earlierAttempts: submissions
      .filter((row) => row.userId === submission.userId && row.activityId === submission.activityId && row.id !== submission.id)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
      .map((row) => ({ id: row.id, attempt: row.attempt, status: row.status, marks: row.marks, maxMarks: row.maxMarks, feedback: row.feedback, submittedAt: row.submittedAt })),
    permissions: { canReview: canReview(viewer, submission) && submission.status === REVIEW_STATUS.PENDING },
  };
}

/**
 * POST /api/submissions/:id/review  Body: { decision: passed | returned, marks, feedback }
 * passed:   the marks must reach the pass mark. The work stays done; the course completes when nothing else waits.
 * returned: the activity is the trainee's current objective again; feedback is required.
 * 200: the submission (getSubmission shape)
 * 403: FORBIDDEN (not a reviewer)   404: SUBMISSION_NOT_FOUND   409: ALREADY_REVIEWED   422: VALIDATION_ERROR (marks, feedback)
 */
export async function reviewSubmission(id, input) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  const submission = submissions.find((row) => row.id === id);
  if (!submission || !canSee(viewer, submission)) {
    throw new ApiError({ status: 404, code: 'SUBMISSION_NOT_FOUND', message: 'This submission does not exist, or you cannot see it.' });
  }
  if (!canReview(viewer, submission)) throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the trainer of the course or of the trainee can review this work.' });
  if (submission.status !== REVIEW_STATUS.PENDING) throw new ApiError({ status: 409, code: 'ALREADY_REVIEWED', message: 'This work was already reviewed.' });
  const values = parseBody(reviewSchema, input);
  if (values.marks > submission.maxMarks) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: `Give ${submission.maxMarks} marks or fewer.`, field: 'marks' });
  }
  const { activity } = partsOf(submission);
  const passPercent = submission.snapshot?.passPercent ?? activity?.passPercent ?? QUIZ_PASS_PERCENT;
  // A quiz: the final score counts the marked-at-once questions and the short answers together.
  let quizScore = null;
  if (submission.activityType === ACTIVITY_TYPES.QUIZ && activity) {
    // The question count at hand-in (the trainer may have edited the quiz since).
    const total = submission.snapshot?.questionCount || activity.questions.length;
    const autoCount = total - submission.maxMarks;
    const autoCorrect = Math.round(((submission.autoScore ?? 0) * autoCount) / 100);
    quizScore = Math.round(((autoCorrect + values.marks) / total) * 100);
  }
  if (values.decision === REVIEW_STATUS.PASSED) {
    // The pass criteria: the marks (or the quiz score) must reach the pass mark.
    const passes = quizScore !== null ? quizScore >= passPercent : values.marks >= passMarksOf(submission.maxMarks, passPercent);
    if (!passes) {
      const needed = quizScore !== null ? `${passPercent}%` : `${passMarksOf(submission.maxMarks, passPercent)} of ${submission.maxMarks} marks`;
      throw new ApiError({ status: 422, code: 'BELOW_PASS_MARK', message: `This is below the pass mark (${needed}). Return it for changes instead.`, field: 'marks' });
    }
  }
  Object.assign(submission, {
    status: values.decision,
    marks: values.marks,
    feedback: values.feedback,
    reviewedAt: new Date().toISOString(),
    reviewedById: viewer.id,
  });
  saveSubmissions();
  if (values.decision === REVIEW_STATUS.PASSED) {
    // Passed: a quiz gets its final score; then the course may be complete.
    if (quizScore !== null) setCompletionScore(submission.userId, submission.activityId, quizScore);
    syncPair(submission.userId, submission.courseId);
  } else {
    // Returned: the activity opens again as the trainee's current objective.
    removeCompletion(submission.userId, submission.activityId);
  }
  return getSubmission(id);
}
