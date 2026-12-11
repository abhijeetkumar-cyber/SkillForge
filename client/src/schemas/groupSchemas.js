// zod describes the shape of data and checks it.
import { z } from 'zod';
// The priorities.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';

/** Create or edit a group. */
export const groupSchema = z.object({
  name: z.string().trim().min(3, 'Enter a group name (3 characters or more).').max(80, 'Use 80 characters or fewer.'),
  description: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
  // The trainees in the group.
  memberIds: z.array(z.string().min(1)).max(200, 'A group has 200 members or fewer.').default([]),
});

// A date from a date input, or null.
const optionalDate = z.preprocess((value) => (value === '' || value === undefined ? null : value), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.').nullable());

/** Assign courses to a group: the courses in order, each with its own dates and note. */
export const groupAssignSchema = z.object({
  courses: z
    .array(
      z
        .object({
          courseId: z.string().min(1),
          startDate: optionalDate,
          dueDate: optionalDate,
          instructions: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
        })
        .refine((item) => !item.startDate || !item.dueDate || item.dueDate >= item.startDate, { error: 'The deadline must be on or after the start date.', path: ['dueDate'] }),
    )
    .min(1, 'Choose at least one course.')
    .max(30, 'Assign 30 courses or fewer at a time.'),
  priority: z.enum(ASSIGNMENT_PRIORITIES.map((item) => item.id)).default('normal'),
  // The members who get the courses (the review step can leave some out).
  traineeIds: z.array(z.string().min(1)).min(1, 'Choose at least one trainee.'),
});
