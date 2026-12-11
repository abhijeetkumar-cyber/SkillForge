// The localStorage "database": handed-in work and its review stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "submissions" table: work a trainee hands in for a trainer to review.
 * The learning service adds a row when a trainee completes an assignment, a practical task,
 * or a quiz with short-answer questions. The trainer reviews it (submissionService).
 * Phase 2: a PostgreSQL table with the same columns; files are in Supabase Storage.
 *
 * Fields:
 * id:            "sub_<uuid>".
 * userId:        the trainee who handed it in.
 * courseId, activityId: what it answers. activityType: assignment, practical or quiz.
 * attempt:       1 for the first hand-in, 2 after the trainer returned the first one, and so on.
 * text:          the written answer, or null.
 * link:          a link (a repository, a shared document), or null.
 * fileId:        an uploaded file (fileStorageService), or null.
 * answers:       for a quiz: the short answers, as { questionId: text }. null for other kinds.
 * autoScore:     for a quiz: the percent of the marked-at-once questions that were right, or null.
 * maxMarks:      the marks the trainer can give (the activity's marks).
 * status:        pending, passed or returned (REVIEW_STATUS).
 * marks, feedback, reviewedAt, reviewedById: the trainer's review (null while pending).
 * submittedAt:   when the trainee handed it in.
 */

// The table name in localStorage.
const SUBMISSIONS_TABLE = 'submissions.v1';

// The saved rows, or an empty table the first time (no demo submissions: only real work).
export const submissions = loadTable(SUBMISSIONS_TABLE, []);

/** Save the table after a change. */
export function saveSubmissions() {
  saveTable(SUBMISSIONS_TABLE, submissions);
}
