// The saved-table helpers.
import { loadTable, saveTable } from '@/lib/mockDb';

/*
 * The personalized learning path of each trainee (one row per trainee). The trainer or manager
 * edits a draft; "Publish" makes it the path the trainee follows from top to bottom.
 * Row: { traineeId, name, description, goals, entries, draft, createdAt, updatedAt, updatedById, publishedAt }
 * Entry: { id, courseId, priority, startDate, dueDate, instructions, unlock ('previous' | 'always' | 'custom'),
 *          prerequisiteCourseIds, source ({ type: 'individual' } or { type: 'group', groupId }), customized, addedAt }
 * draft: { name, description, goals, entries } or null.
 * Phase 2: a learning_paths table and a learning_path_entries table with a position column.
 */
const TABLE = 'trainingPaths.v1';

// The saved rows, or none the first time (the service makes a path from the assigned courses).
export const trainingPaths = loadTable(TABLE, []);

/** Save the table after a change. */
export function saveTrainingPaths() {
  saveTable(TABLE, trainingPaths);
}
