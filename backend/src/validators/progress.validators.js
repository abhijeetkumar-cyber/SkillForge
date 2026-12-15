/**
 * Request schemas of course learning and reviews (Phase 7): the shapes and messages of
 * client/src/components/learn/HandInForm.jsx, QuizForm.jsx and client/src/schemas/submissionSchemas.js,
 * written again for the backend (ADR-011 §5).
 *
 * These schemas check the SHAPE only. Whether the evidence proves the work (reading time,
 * watch time, quiz answers, a real written answer) is decided by courseLearning.service.js,
 * with the mock's codes and messages.
 */

const { z } = require('./common');
const { HAND_IN_LIMITS, REVIEW_STATUS } = require('../models/enums');

const MAX_ANSWERS = 30; // a quiz has 30 questions or fewer

/**
 * POST /activities/:id/complete: the evidence (the body IS the evidence, flat, so a problem's
 * field is the form's own field name: text, link, file, or a question id).
 */
const completeBody = z
  .strictObject({
    // A lesson: the trainee scrolled to the end.
    reachedEnd: z.boolean({ error: 'Enter a valid value.' }).optional(),
    // The mock sent the player's count; it is accepted and ignored (the server counts heartbeats).
    watchedSeconds: z.number({ error: 'Enter a valid value.' }).min(0).max(100000).optional(),
    // A quiz: option numbers, or text for short answers, by question id.
    answers: z
      .record(
        z.string().max(20),
        z.union([z.number().int().min(0).max(20), z.string().max(HAND_IN_LIMITS.SHORT_ANSWER, 'Use 2000 characters or fewer.')], { error: 'Choose an answer.' }),
      )
      .refine((answers) => Object.keys(answers).length <= MAX_ANSWERS, 'A quiz has 30 questions or fewer.')
      .optional(),
    // An assignment or a practical task.
    text: z.string({ error: 'Enter a valid value.' }).trim().max(HAND_IN_LIMITS.TEXT, 'Use 5000 characters or fewer.').optional(),
    link: z.string({ error: 'Enter a valid value.' }).trim().max(HAND_IN_LIMITS.LINK, 'Use 500 characters or fewer.').optional(),
    fileId: z.string({ error: 'Upload the file again.' }).max(64, 'Upload the file again.').nullable().optional(),
  });

/** POST /activities/:id/progress: a video heartbeat; paused: true stops the clock. */
const videoProgressBody = z.strictObject({ paused: z.boolean({ error: 'Enter a valid value.' }).optional() });

/** POST /submissions/:id/review: the "Review submission" form (submissionSchemas.js reviewSchema). */
const reviewBody = z
  .strictObject({
    decision: z.enum([REVIEW_STATUS.PASSED, REVIEW_STATUS.RETURNED], { error: 'Choose Pass or Return for changes.' }),
    marks: z.preprocess(
      (value) => (value === '' || value === null ? undefined : typeof value === 'string' ? Number(value) : value),
      z.number({ error: 'Enter the marks as a whole number.' }).int('Enter the marks as a whole number.').min(0, 'Use 0 or more.'),
    ),
    feedback: z.string({ error: 'Use 2000 characters or fewer.' }).trim().max(HAND_IN_LIMITS.FEEDBACK, 'Use 2000 characters or fewer.').default(''),
  })
  // Returned work needs a reason, so the trainee knows what to change.
  .refine((values) => values.decision !== REVIEW_STATUS.RETURNED || values.feedback.length >= 10, {
    error: 'Tell the trainee what to change (10 characters or more).',
    path: ['feedback'],
  });

/** GET /submissions?status=&courseId=&traineeId= */
const submissionListQuery = z.object({
  status: z.enum([...Object.values(REVIEW_STATUS), 'all'], { error: 'Choose a valid status.' }).default(REVIEW_STATUS.PENDING),
  courseId: z.string().trim().max(64).default(''),
  traineeId: z.string().trim().max(64).default(''),
});

/** POST /users/:id/assessments/:activityId/attempts: an optional note. */
const grantBody = z.strictObject({
  note: z.string({ error: 'Use 300 characters or fewer.' }).trim().max(HAND_IN_LIMITS.NOTE, 'Use 300 characters or fewer.').default(''),
});

module.exports = { completeBody, videoProgressBody, reviewBody, submissionListQuery, grantBody };
