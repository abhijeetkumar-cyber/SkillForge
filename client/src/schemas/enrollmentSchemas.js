// zod describes the shape of data and checks it.
import { z } from 'zod';
// The priorities of an assigned course.
import { ASSIGNMENT_PRIORITIES } from '@/constants/courses';

/*
 * The "Assign course" form of a manager or a trainer. The modal validates with this schema,
 * and enrollmentService.assignCourse() checks it again (a server must not trust the browser).
 */

// The "Assign course" form (manager and trainer): a course and an optional due date.
export const assignCourseSchema = z.object({
  // The course id from the catalogue.
  courseId: z.string().min(1, 'Choose a course.'),
  // A date from <input type="date"> ("2026-12-20"), or empty for no due date.
  dueDate: z.preprocess(
    // '' and undefined become null: no due date.
    (value) => (value === '' || value === undefined ? null : value),
    // Otherwise "YYYY-MM-DD", today or later. The string compares like a date in this format.
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.')
      .refine((value) => value >= todayIso(), 'Pick today or a later date.')
      .nullable(),
  ),
});

// An optional date from <input type="date">: '' becomes null; otherwise "YYYY-MM-DD", today or later.
const optionalFutureDate = z.preprocess(
  (value) => (value === '' || value === undefined ? null : value),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.')
    .refine((value) => value >= todayIso(), 'Pick today or a later date.')
    .nullable(),
);

// The fields of the "Assign Course" form (trainer: several trainees; manager: one trainee).
const assignFields = z.object({
  courseId: z.string().min(1, 'Choose a course.'),
  // The trainees who get the course: one or more user ids.
  traineeIds: z.array(z.string().min(1)).min(1, 'Choose at least one trainee.').max(200, 'Assign to 200 trainees or fewer at a time.'),
  // When the trainee should start, or null (now).
  startDate: optionalFutureDate,
  // When it is due, or null (no due date).
  dueDate: optionalFutureDate,
  priority: z.enum(ASSIGNMENT_PRIORITIES.map((item) => item.id), { error: 'Choose a priority.' }).default('normal'),
  // A note to the trainees.
  instructions: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
});

/** Assign Course: the due date is on or after the start date. */
export const assignCoursesSchema = assignFields.refine((values) => !values.startDate || !values.dueDate || values.dueDate >= values.startDate, {
  error: 'Pick a due date on or after the start date.',
  path: ['dueDate'],
  when: (payload) => assignFields.pick({ startDate: true, dueDate: true }).safeParse(payload.value).success,
});

/** Today as "YYYY-MM-DD" in local time, to compare with the date input. */
export function todayIso() {
  // The current moment.
  const now = new Date();
  // padStart(2, '0') turns 7 into "07".
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  // getMonth() counts from 0, so +1 above gives the calendar month.
  return `${now.getFullYear()}-${month}-${day}`;
}
