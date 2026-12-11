// The saved-table helpers.
import { loadTable, saveTable } from '@/lib/mockDb';

/*
 * Extra attempts that staff gave a trainee for one assessment (a quiz, an assignment or a practical
 * task) after the trainee used all their tries. Each row adds one try.
 * Row: { id, userId, activityId, grantedById, grantedAt, note }
 * courseLearningService adds the rows to the limit of the assessment (attemptInfo).
 * Phase 2: an attempt_grants table.
 */
const TABLE = 'attemptGrants.v1';

// The saved rows, or an empty list the first time.
export const attemptGrants = loadTable(TABLE, []);

/** Save the table after a change. */
export function saveAttemptGrants() {
  saveTable(TABLE, attemptGrants);
}

/** How many extra tries this person has for this assessment. */
export function extraAttemptsOf(userId, activityId) {
  return attemptGrants.filter((row) => row.userId === userId && row.activityId === activityId).length;
}
