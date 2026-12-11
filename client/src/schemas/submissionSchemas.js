// zod describes the shape of data and checks it.
import { z } from 'zod';
// The review states.
import { REVIEW_STATUS } from '@/constants/courses';

/*
 * The "Review Submission" form of a trainer. submissionService checks it again, and also that
 * the marks are not more than the activity's marks.
 */
export const reviewSchema = z
  .object({
    // Pass the work, or return it for changes.
    decision: z.enum([REVIEW_STATUS.PASSED, REVIEW_STATUS.RETURNED], { error: 'Choose Pass or Return for changes.' }),
    // The marks given: a whole number, 0 or more.
    marks: z.preprocess(
      (value) => (value === '' || value === null ? undefined : Number(value)),
      z.number({ error: 'Enter the marks as a whole number.' }).int('Enter the marks as a whole number.').min(0, 'Use 0 or more.'),
    ),
    // The feedback the trainee reads.
    feedback: z.string().trim().max(2000, 'Use 2000 characters or fewer.').default(''),
  })
  // Returned work needs a reason, so the trainee knows what to change.
  .refine((values) => values.decision !== REVIEW_STATUS.RETURNED || values.feedback.length >= 10, {
    error: 'Tell the trainee what to change (10 characters or more).',
    path: ['feedback'],
  });
