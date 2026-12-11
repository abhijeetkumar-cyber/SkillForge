// The saved-table helpers.
import { loadTable, saveTable } from '@/lib/mockDb';

/*
 * Groups of trainees, like "Full Stack Batch A". A trainer or a manager makes a group of the
 * trainees they manage and assigns courses to all of them at once.
 * Row: { id, name, description, ownerId, memberIds, status ('active' | 'archived'), createdAt, updatedAt, archivedAt }
 * Phase 2: a groups table and a group_members table.
 */
const TABLE = 'groups.v1';

// The demo group: the two trainees of trainer Asha (usr_trainer_01).
const SEED_GROUPS = [
  {
    id: 'grp_full_stack_a',
    name: 'Full Stack Batch A',
    description: 'New developers who joined in the autumn intake.',
    ownerId: 'usr_trainer_01',
    memberIds: ['usr_employee_01', 'usr_employee_02'],
    status: 'active',
    createdAt: '2026-11-02T09:00:00.000Z',
    updatedAt: '2026-11-02T09:00:00.000Z',
    archivedAt: null,
  },
];

// The saved rows, or the seed rows the first time.
export const groups = loadTable(TABLE, SEED_GROUPS);

/** Save the table after a change. */
export function saveGroups() {
  saveTable(TABLE, groups);
}
