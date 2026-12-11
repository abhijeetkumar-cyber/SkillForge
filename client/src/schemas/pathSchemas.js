// zod describes the shape of data and checks it.
import { z } from 'zod';
// The priorities.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';

/*
 * The learning path editor. The page validates with this schema, and trainingPathService
 * checks it again. Dates come from <input type="date"> ("2026-12-20") or are empty.
 */

// A date from a date input, or null.
const optionalDate = z.preprocess((value) => (value === '' || value === undefined ? null : value), z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Enter a valid date.').nullable());

/** How a course in the path opens: after the course before it, at once, or after chosen courses. */
export const UNLOCK_MODES = Object.freeze({ PREVIOUS: 'previous', ALWAYS: 'always', CUSTOM: 'custom' });

/** One course of the path. */
export const pathEntrySchema = z
  .object({
    // The entry id; empty for a new entry.
    id: z.string().default(''),
    courseId: z.string().min(1, 'Choose a course.'),
    priority: z.enum(ASSIGNMENT_PRIORITIES.map((item) => item.id)).default('normal'),
    startDate: optionalDate,
    dueDate: optionalDate,
    instructions: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
    unlock: z.enum(Object.values(UNLOCK_MODES)).default(UNLOCK_MODES.PREVIOUS),
    // The courses that must be completed first (unlock "custom" only).
    prerequisiteCourseIds: z.array(z.string()).default([]),
  })
  .refine((entry) => !entry.startDate || !entry.dueDate || entry.dueDate.slice(0, 10) >= entry.startDate.slice(0, 10), { error: 'The deadline must be on or after the start date.', path: ['dueDate'] })
  .refine((entry) => entry.unlock !== UNLOCK_MODES.CUSTOM || entry.prerequisiteCourseIds.length > 0, { error: 'Choose at least one course that must come first.', path: ['prerequisiteCourseIds'] });

/** The whole path. */
export const pathSchema = z.object({
  name: z.string().trim().min(3, 'Enter a path name (3 characters or more).').max(120, 'Use 120 characters or fewer.'),
  description: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
  // The training goals: one per line.
  goals: z.string().trim().max(2000, 'Use 2000 characters or fewer.').default(''),
  entries: z.array(pathEntrySchema).max(60, 'A path has 60 courses or fewer.'),
});
