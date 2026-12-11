// The role names, to check roles without typing strings by hand.
import { ROLES } from '@/constants/roles';
// The mock tables.
import { departments } from '@/data/departments';
import { saveUsers, users } from '@/data/users';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The shared access rules.
import { canAssignTrainer, findVisibleUser, requireRole } from '@/services/accessRules';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';

/*
 * Mock of the user admin API (Phase 2: Express + Prisma):
 *   GET   /api/users?role=trainer          listTrainers()     (manager, admin)
 *   GET   /api/users?role=manager          listManagers()     (admin: the invite form)
 *   PATCH /api/users/:userId/trainer       assignTrainer(userId, trainerId, instruction)   (the trainee's manager, or an admin)
 * The people list with progress (GET /api/users) is listPeople() in profileService.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 350;

/** One person in the short form of a picker: id, name, job title and department. */
function toOption(person) {
  // The department row, for its name.
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  return {
    id: person.id,
    name: person.name,
    jobTitle: person.jobTitle,
    department: department ? { id: department.id, name: department.name } : null,
  };
}

/** The active users of one role, as options sorted by name. */
function activeOptionsOf(role) {
  return (
    users
      // Only this role, and only people who can still log in.
      .filter((person) => person.role === role && person.status === 'active')
      // The short form, then A to Z.
      .map(toOption)
      .sort((a, b) => a.name.localeCompare(b.name))
  );
}

/**
 * GET /api/users?role=trainer
 * 200:  { items: [{ id, name, jobTitle, department, traineeCount }], total }
 * 401:  UNAUTHENTICATED   403: FORBIDDEN (trainers and trainees)
 */
export async function listTrainers() {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // A manager picks a trainer from this list; an admin sees it too.
  requireRole(viewer, [ROLES.MANAGER, ROLES.ADMIN], 'Only managers and admins can see the list of trainers.');
  // Each trainer with the number of trainees who point to them (a count made here, not on the page).
  const items = activeOptionsOf(ROLES.TRAINER).map((trainer) => ({
    ...trainer,
    traineeCount: users.filter((person) => person.trainerId === trainer.id).length,
  }));
  return { items, total: items.length };
}

/**
 * GET /api/users?role=manager
 * 200:  { items: [{ id, name, jobTitle, department }], total }
 * 401:  UNAUTHENTICATED   403: FORBIDDEN (not an admin)
 */
export async function listManagers() {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  // Imitate network time.
  await wait(LATENCY_MS);
  // Only the admin needs it: the "Invite user" form picks the new person's manager.
  requireRole(viewer, [ROLES.ADMIN], 'Only an admin can see the list of managers.');
  const items = activeOptionsOf(ROLES.MANAGER);
  return { items, total: items.length };
}

/**
 * PATCH /api/users/:userId/trainer
 * Body: { trainerId, instruction }   instruction: an optional note for the trainer (500 characters or fewer)
 * 200:  { id, trainer: { id, name }, instruction, assignedAt, previousTrainer: { id, name } | null }
 * 401:  UNAUTHENTICATED
 * 403:  FORBIDDEN (not the trainee's manager or an admin)
 * 404:  USER_NOT_FOUND (no such person, or not visible to the viewer)
 * 422:  VALIDATION_ERROR, field "trainerId" (not an active trainer) or "instruction" (too long)
 */
export async function assignTrainer(userId, trainerId, instruction = '') {
  // The logged-in user, or 401.
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  // Managers (their team) and admins (every trainee).
  requireRole(viewer, [ROLES.MANAGER, ROLES.ADMIN], 'Only the trainee’s manager or an admin can choose the trainer.');
  // 404 when the person does not exist or is not visible.
  const person = findVisibleUser(viewer, userId);
  if (!canAssignTrainer(viewer, person)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can choose a trainer only for active trainees you manage.' });
  }
  // The trainer must be an active trainer.
  const trainer = users.find((candidate) => candidate.id === trainerId);
  if (!trainer || trainer.role !== ROLES.TRAINER || trainer.status !== 'active') {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose a trainer from the list.', field: 'trainerId' });
  }
  // The note for the trainer: trimmed text, at most 500 characters.
  const note = String(instruction ?? '').trim();
  if (note.length > 500) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Use 500 characters or fewer.', field: 'instruction' });
  }
  // The trainer before the change, for the answer ("changed from …").
  const previous = users.find((candidate) => candidate.id === person.trainerId);
  // Save the trainer, the note, and who set it when.
  person.trainerId = trainer.id;
  person.trainerInstruction = note;
  person.trainerAssignedAt = new Date().toISOString();
  person.trainerAssignedById = viewer.id;
  saveUsers();
  return {
    id: person.id,
    trainer: { id: trainer.id, name: trainer.name },
    instruction: note,
    assignedAt: person.trainerAssignedAt,
    previousTrainer: previous && previous.id !== trainer.id ? { id: previous.id, name: previous.name } : null,
  };
}
