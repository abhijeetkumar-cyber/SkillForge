// The localStorage "database": a trainer's unpublished course changes stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "course drafts" table: the working copy of a course while a trainer edits it.
 * Trainees always read the live tables (courses, courseChapters, courseActivities). The course
 * builder writes every change to the draft; "Publish updates" copies the draft to the live tables
 * and removes the draft; "Discard changes" removes it. One draft per course.
 * Phase 2: a course_drafts table with a JSON column, or a version column on each content row.
 *
 * Fields:
 * courseId:     the course.
 * course:       the course details being edited (title, description, categoryId, level,
 *               durationMinutes, objectives, prerequisites, tags, certificateValidMonths, thumbnailFileId).
 * modules:      [{ id, title, description }] in order. The ids of existing modules stay the same.
 * activities:   full activity rows (chapterId = a module id; order = the position in the course).
 * createdAt, updatedAt, updatedById: when the draft started, its last change, and who made it.
 */

// The table name in localStorage.
const DRAFTS_TABLE = 'courseDrafts.v1';

// The saved rows, or an empty table the first time.
export const courseDrafts = loadTable(DRAFTS_TABLE, []);

/** Save the table after a change. */
export function saveCourseDrafts() {
  saveTable(DRAFTS_TABLE, courseDrafts);
}
