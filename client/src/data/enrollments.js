// The reasons a person has a course: mandatory, or assigned by a manager or a trainer.
import { ENROLLMENT_SOURCES } from '@/constants/training';
// The mock "courses" table, to read the lesson count of each course.
import { courses } from '@/data/courses';
// daysFromNow(n) gives the ISO date string of today plus n days (negative n: in the past).
import { daysFromNow } from '@/lib/dates';
// The localStorage "database": assigned courses and progress stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "enrollments" table: one row for each person and course, with that
 * person's progress. Step 4 adds lesson-level progress and quiz attempts.
 *
 * The dates are counted from today, so the demo always shows overdue,
 * due-soon and expiring training. They are counted on the first run in a
 * browser; after that the saved table keeps them.
 *
 * Who gave the course: assignedById (the user who assigned it), assignedAt and
 * dueDate (null: no due date). The API sends assignedById as
 * assignedBy { id, name, role } (see profileService.toPublicEnrollment).
 * Nobody enrolls themselves: every row is mandatory, or assigned by the
 * person's manager or trainer.
 */

// Take the source values out of the object, so the rows below can write MANDATORY
// and not ENROLLMENT_SOURCES.MANDATORY.
const { MANDATORY, MANAGER, TRAINER } = ENROLLMENT_SOURCES;
// Short names for the user ids that assign training.
const ADMIN = 'usr_admin_01';
const MANAGER_VIKRAM = 'usr_manager_01';
const TRAINER_ASHA = 'usr_trainer_01';
const TRAINER_ROHAN = 'usr_trainer_02';

// A counter for the row ids. "let" because it goes up by one for each row.
let nextNumber = 1;

/**
 * One enrollment row.
 *   done:        the number of lessons completed (in progress)
 *   completed:   days since the course was completed (finished courses)
 *   due:         days until the due date (negative: already past)
 *   lastActive:  days since the last lesson was opened
 *   score:       the final quiz score in percent
 *   by:          who assigned it (mandatory training, and no "by": the admin who made the rule)
 */
// The last parameter is an options object with defaults. "= {}" lets a call leave it out.
// completed, due and by have no default, so they are undefined when not given.
function enrollment(userId, courseId, source, { done = 0, completed, due, lastActive = 2, score = null, by } = {}) {
  // Find the course, to know how many lessons it has.
  const course = courses.find((candidate) => candidate.id === courseId);
  // A "completed" value means the course is finished.
  const isCompleted = completed !== undefined;
  // A finished course has all its lessons done. Otherwise use the "done" option.
  const lessonCount = isCompleted ? course.lessonCount : done;
  // When the course was assigned: 21 days before completion, or 30 days ago for open courses.
  const assignedDaysAgo = isCompleted ? completed + 21 : 30;
  // When the person started: 10 days before completion, or 20 days ago for open courses.
  const startedDaysAgo = isCompleted ? completed + 10 : 20;

  // Build the row with the same columns as the future PostgreSQL table.
  return {
    // An id like "enr_001". padStart adds zeros in front until the number has 3 digits.
    // "nextNumber++" uses the current value, then adds 1 for the next row.
    id: `enr_${String(nextNumber++).padStart(3, '0')}`,
    userId,
    courseId,
    source,
    // Who assigned it: "by", or the admin when "by" is not given.
    assignedById: by ?? ADMIN,
    // A minus sign, because the date is in the past.
    assignedAt: daysFromNow(-assignedDaysAgo),
    // No "due" option: no due date (null). Otherwise today plus "due" days.
    dueDate: due === undefined ? null : daysFromNow(due),
    completedLessonCount: lessonCount,
    // A start date only when at least one lesson is done.
    startedAt: lessonCount > 0 ? daysFromNow(-startedDaysAgo) : null,
    // A completion date only for finished courses.
    completedAt: isCompleted ? daysFromNow(-completed) : null,
    // The last activity: the completion day for finished courses, "lastActive" days ago
    // for started courses, and null when nothing has been opened yet.
    lastActivityAt: isCompleted ? daysFromNow(-completed) : lessonCount > 0 ? daysFromNow(-lastActive) : null,
    quizScore: score,
  };
}

// The seed table: 43 rows, grouped by person. Each call to enrollment() makes one row.
// Read a call like this: enrollment(who, which course, why, { progress and dates }).
const SEED_ENROLLMENTS = [
  // Rahul Mehta, Software Engineer: one mandatory course overdue.
  // Two compliance courses done, security awareness 5 days late, data privacy due in 20 days,
  // React assigned by his manager, and two courses from his trainer Asha.
  enrollment('usr_employee_01', 'crs_posh', MANDATORY, { completed: 40, score: 90 }),
  enrollment('usr_employee_01', 'crs_code_of_conduct', MANDATORY, { completed: 200, score: 100 }),
  enrollment('usr_employee_01', 'crs_security_awareness', MANDATORY, { done: 2, due: -5, lastActive: 9 }),
  enrollment('usr_employee_01', 'crs_data_privacy', MANDATORY, { due: 20 }),
  enrollment('usr_employee_01', 'crs_react_fundamentals', MANAGER, { done: 7, due: 10, lastActive: 1, by: MANAGER_VIKRAM }),
  enrollment('usr_employee_01', 'crs_git_workflow', TRAINER, { completed: 15, score: 85, by: TRAINER_ASHA }),
  enrollment('usr_employee_01', 'crs_ai_at_work', TRAINER, { done: 1, due: 25, lastActive: 6, by: TRAINER_ASHA }),

  // Vikram Shah, Engineering Manager: a certificate that expires soon.
  // His POSH course was completed 345 days ago, so its 12-month certificate ends in about 20 days.
  // The feedback course and the team course have no "by", so the admin assigned them.
  enrollment('usr_manager_01', 'crs_posh', MANDATORY, { completed: 345, score: 95 }),
  enrollment('usr_manager_01', 'crs_code_of_conduct', MANDATORY, { completed: 120, score: 100 }),
  enrollment('usr_manager_01', 'crs_security_awareness', MANDATORY, { completed: 60, score: 80 }),
  enrollment('usr_manager_01', 'crs_data_privacy', MANDATORY, { done: 3, due: 12, lastActive: 4 }),
  enrollment('usr_manager_01', 'crs_first_team', MANAGER, { completed: 90, score: 88 }),
  enrollment('usr_manager_01', 'crs_feedback', MANAGER, { done: 2, due: 30, lastActive: 3 }),

  // Asha Verma, trainer: all mandatory training done.
  // A good example of a "complete" profile, plus two courses from her manager Vikram.
  enrollment('usr_trainer_01', 'crs_posh', MANDATORY, { completed: 100, score: 100 }),
  enrollment('usr_trainer_01', 'crs_code_of_conduct', MANDATORY, { completed: 100, score: 100 }),
  enrollment('usr_trainer_01', 'crs_security_awareness', MANDATORY, { completed: 80, score: 95 }),
  enrollment('usr_trainer_01', 'crs_data_privacy', MANDATORY, { completed: 75, score: 90 }),
  enrollment('usr_trainer_01', 'crs_ai_at_work', MANAGER, { completed: 30, score: 92, by: MANAGER_VIKRAM }),
  enrollment('usr_trainer_01', 'crs_feedback', MANAGER, { done: 1, lastActive: 12, by: MANAGER_VIKRAM }),

  // Priya Nair, admin: an expired certificate and a course due in 3 days.
  // POSH was completed 375 days ago, so its 12-month certificate has expired.
  enrollment('usr_admin_01', 'crs_posh', MANDATORY, { completed: 375, score: 85 }),
  enrollment('usr_admin_01', 'crs_code_of_conduct', MANDATORY, { completed: 150, score: 100 }),
  enrollment('usr_admin_01', 'crs_security_awareness', MANDATORY, { done: 4, due: 3, lastActive: 1 }),
  enrollment('usr_admin_01', 'crs_data_privacy', MANDATORY, { due: 20 }),

  // Meera Iyer, Frontend Developer (Vikram's team): on track.
  // All mandatory training done, React done, and a Node.js course in progress.
  enrollment('usr_employee_02', 'crs_posh', MANDATORY, { completed: 180, score: 95 }),
  enrollment('usr_employee_02', 'crs_code_of_conduct', MANDATORY, { completed: 180, score: 100 }),
  enrollment('usr_employee_02', 'crs_security_awareness', MANDATORY, { completed: 50, score: 90 }),
  enrollment('usr_employee_02', 'crs_data_privacy', MANDATORY, { completed: 20, score: 85 }),
  enrollment('usr_employee_02', 'crs_react_fundamentals', MANAGER, { completed: 25, score: 95, by: MANAGER_VIKRAM }),
  enrollment('usr_employee_02', 'crs_node_api', MANAGER, { done: 5, due: 45, lastActive: 2, by: MANAGER_VIKRAM }),

  // Karan Malhotra, QA Engineer (Vikram's team, joined recently): behind.
  // Two mandatory courses are 8 days late, so the manager sees overdue training in his team.
  enrollment('usr_employee_03', 'crs_posh', MANDATORY, { due: -8 }),
  enrollment('usr_employee_03', 'crs_code_of_conduct', MANDATORY, { done: 1, due: -8, lastActive: 15 }),
  enrollment('usr_employee_03', 'crs_security_awareness', MANDATORY, { done: 2, due: 6, lastActive: 5 }),
  enrollment('usr_employee_03', 'crs_git_workflow', MANAGER, { due: 14, by: MANAGER_VIKRAM }),

  // Sneha Pillai, Account Executive (Anita's team, trainer Rohan).
  // Mixed progress, plus a sales course from her trainer.
  enrollment('usr_employee_04', 'crs_posh', MANDATORY, { completed: 160, score: 90 }),
  enrollment('usr_employee_04', 'crs_code_of_conduct', MANDATORY, { completed: 160, score: 95 }),
  enrollment('usr_employee_04', 'crs_security_awareness', MANDATORY, { done: 3, due: 9, lastActive: 2 }),
  enrollment('usr_employee_04', 'crs_data_privacy', MANDATORY, { due: 20 }),
  enrollment('usr_employee_04', 'crs_discovery_calls', TRAINER, { done: 4, due: 15, lastActive: 1, by: TRAINER_ROHAN }),

  // Deepak Joshi, Financial Analyst (Anita's team, trainer Rohan).
  // All mandatory training done, plus a finance course from his trainer.
  enrollment('usr_employee_05', 'crs_posh', MANDATORY, { completed: 300, score: 100 }),
  enrollment('usr_employee_05', 'crs_code_of_conduct', MANDATORY, { completed: 300, score: 100 }),
  enrollment('usr_employee_05', 'crs_security_awareness', MANDATORY, { completed: 45, score: 85 }),
  enrollment('usr_employee_05', 'crs_data_privacy', MANDATORY, { completed: 44, score: 90 }),
  enrollment('usr_employee_05', 'crs_excel_reporting', TRAINER, { done: 6, due: 18, lastActive: 3, by: TRAINER_ROHAN }),
];

// The name of the table in localStorage ("v2" changes when the seed rows change).
const ENROLLMENTS_TABLE = 'enrollments.v2';

// "export" lets the services import the array: the saved table, or the seed rows the first time.
export const enrollments = loadTable(ENROLLMENTS_TABLE, SEED_ENROLLMENTS);

/** Save the table after a service changed it (an assigned course, or new progress). */
export function saveEnrollments() {
  saveTable(ENROLLMENTS_TABLE, enrollments);
}
