// The localStorage "database": the files a manager or trainer adds to one trainee stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

/**
 * Mock "trainee resources" table: learning resources for one trainee (not the shared library).
 * A manager (or the trainee's trainer) uploads a PDF for a trainee; the trainee sees it on their
 * Resources page. The file body is in fileStorageService.
 *
 * Fields:
 * id:           "trs_<uuid>".
 * traineeId:    the trainee the resource is for.
 * title, description: the text the trainee sees.
 * categoryId:   one of TRAINEE_RESOURCE_CATEGORIES.
 * fileId:       the stored PDF.
 * downloadable: true: the trainee may download it; false: view only.
 * instructions: what the trainee should do with it, or "".
 * addedById, addedAt: who added it and when.
 * openedAt:     when the trainee first opened it, or null (the manager sees it).
 */

// The table name in localStorage.
const TRAINEE_RESOURCES_TABLE = 'traineeResources.v1';

// The saved rows, or an empty table the first time.
export const traineeResources = loadTable(TRAINEE_RESOURCES_TABLE, []);

/** Save the table after a change. */
export function saveTraineeResources() {
  saveTable(TRAINEE_RESOURCES_TABLE, traineeResources);
}
