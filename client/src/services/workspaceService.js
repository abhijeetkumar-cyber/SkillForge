// Course and review statuses.
import { COURSE_STATUS, REVIEW_STATUS } from '@/constants/courses';
// The invite statuses (pending invites on the admin overview).
import { INVITE_STATUS } from '@/constants/invites';
// The role values.
import { ROLES } from '@/constants/roles';
// The learner statuses (falling behind, completed, ...).
import { ENROLLMENT_SOURCE_LABELS, ENROLLMENT_STATUS, LEARNER_STATUS } from '@/constants/training';
// The course categories are the resource topics (Software engineering, Security, ...).
import { RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// The tables.
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments } from '@/data/enrollments';
import { groups } from '@/data/groups';
import { invites } from '@/data/invites';
import { submissions } from '@/data/submissions';
import { users } from '@/data/users';
// Fake network time.
import { wait } from '@/lib/wait';
// The role rules.
import { canAssignCourse, canAssignTrainer, canManageCourse, findVisibleUser, isTrainee, peopleVisibleTo, requireRole } from '@/services/accessRules';
// The logged-in user of this request.
import { requireRequestUser } from '@/services/mockSession';
// A trainee's training numbers (made in profileService, never in pages).
import { trainingOf } from '@/services/profileService';
// The trainee rows of the supervision directory (status, progress, last activity).
import { supervisedTrainees, toTraineeRow } from '@/services/supervisionService';
// The state of a trainee's learning path (is a course still open?).
import { buildPathState } from '@/services/trainingPathService';

/*
 * Mock of the management workspace API (Phase 2: Express + Prisma). The numbers are made here.
 *   GET /api/workspace/overview            getWorkspaceOverview()    (admin, manager, trainer: one shape per role)
 *   GET /api/workspace/catalogue?search=   listCatalogue(filters)    (published courses, with assignment counts in the viewer's scope)
 *   GET /api/workspace/staff?role=         listStaff(role)           (trainers: admin and manager; managers: admin)
 *   GET /api/workspace/trainees/:userId    getTraineeWorkspaceInfo(userId)   (the profile extras: account status, trainer note, groups, path)
 * Scope: an admin sees every trainee, a manager their team, a trainer their trainees (accessRules).
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 350;
const STAFF_ONLY = 'Only admins, managers and trainers use the workspace.';

/** The label of a course category, or the id when it is unknown. */
function categoryLabelOf(categoryId) {
  return RESOURCE_TOPIC_LABELS[categoryId] ?? categoryId;
}

/** { id, name } of a user, or null. */
function refOf(userId) {
  const person = users.find((candidate) => candidate.id === userId);
  return person ? { id: person.id, name: person.name } : null;
}

/** The department of a person as { id, name }, or null. */
function departmentOf(person) {
  const department = departments.find((candidate) => candidate.id === person.departmentId);
  return department ? { id: department.id, name: department.name } : null;
}

/** true when the trainee has a path with a course still to do (a current or open item). */
function hasActivePath(person, now) {
  const state = buildPathState(person, now);
  return state.total > 0 && state.completedCount < state.total;
}

/** The submissions this viewer reviews or watches: admin all; trainer their courses and trainees; manager their team. */
function submissionsInScope(viewer, traineeIds) {
  if (viewer.role === ROLES.ADMIN) return submissions;
  if (viewer.role === ROLES.TRAINER) {
    const mine = new Set(courses.filter((course) => course.trainerId === viewer.id).map((course) => course.id));
    return submissions.filter((row) => mine.has(row.courseId) || traineeIds.has(row.userId));
  }
  return submissions.filter((row) => traineeIds.has(row.userId));
}

/** A short submission row for the dashboards. */
function toRecentSubmission(row) {
  const course = courses.find((candidate) => candidate.id === row.courseId);
  return {
    id: row.id,
    trainee: refOf(row.userId),
    course: course ? { id: course.id, title: course.title } : null,
    status: row.status,
    attempt: row.attempt,
    submittedAt: row.submittedAt,
  };
}

/** The trainee rows that need attention: falling behind first, then work waiting for review. */
function needsAttention(rows) {
  return rows
    .filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND || row.pendingReviews > 0)
    .sort((a, b) => Number(b.status === LEARNER_STATUS.FALLING_BEHIND) - Number(a.status === LEARNER_STATUS.FALLING_BEHIND) || a.name.localeCompare(b.name))
    .slice(0, 8)
    .map(({ courseIds, ...row }) => row);
}

/**
 * GET /api/workspace/overview
 * 200: { role, counts: {...}, needsAttention: [trainee row], recentSubmissions: [...], deadlines: [...] }
 *   admin:   counts { users, trainees, trainers, managers, courses, publishedCourses, activePaths, pendingInvites, completionPercent, overdue, pendingReviews, deactivated }
 *   manager: counts { trainees, trainers, activeCourses, behindSchedule, upcomingDeadlines, completedCourses, pendingAssessments }
 *   trainer: counts { trainees, groups, courses, publishedCourses, activePaths, pendingReviews }
 * 403: FORBIDDEN (trainees)
 */
export async function getWorkspaceOverview() {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], STAFF_ONLY);
  const now = new Date();
  const nowIso = now.toISOString();
  // The trainees in this viewer's scope, as supervision rows.
  const trainees = supervisedTrainees(viewer).filter((person) => person.status === 'active');
  const rows = trainees.map((person) => toTraineeRow(person, now));
  const traineeIds = new Set(trainees.map((person) => person.id));
  const scopedSubmissions = submissionsInScope(viewer, traineeIds);
  const pendingReviews = scopedSubmissions.filter((row) => row.status === REVIEW_STATUS.PENDING).length;
  const recentSubmissions = [...scopedSubmissions].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)).slice(0, 6).map(toRecentSubmission);
  const activePaths = trainees.filter((person) => hasActivePath(person, now)).length;
  // Open courses with a due date in the next 14 days (or overdue), nearest first.
  const soon = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();
  const deadlines = enrollments
    .filter((row) => traineeIds.has(row.userId) && !row.completedAt && row.dueDate && row.dueDate <= soon)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8)
    .map((row) => ({
      id: row.id,
      trainee: refOf(row.userId),
      course: { id: row.courseId, title: courses.find((course) => course.id === row.courseId)?.title ?? 'Deleted course' },
      dueDate: row.dueDate,
      isOverdue: row.dueDate < nowIso,
    }));
  const base = { role: viewer.role, needsAttention: needsAttention(rows), recentSubmissions, deadlines };

  if (viewer.role === ROLES.ADMIN) {
    const active = users.filter((person) => person.status === 'active');
    const countRole = (role) => active.filter((person) => person.role === role).length;
    // Every enrollment of an active person, for the completion rate.
    const items = active.flatMap((person) => trainingOf(person, now).items);
    const completed = items.filter((item) => item.status === ENROLLMENT_STATUS.COMPLETED).length;
    return {
      ...base,
      counts: {
        users: active.length,
        trainees: countRole(ROLES.EMPLOYEE),
        trainers: countRole(ROLES.TRAINER),
        managers: countRole(ROLES.MANAGER),
        courses: courses.length,
        publishedCourses: courses.filter((course) => course.status === COURSE_STATUS.PUBLISHED).length,
        activePaths,
        pendingInvites: invites.filter((invite) => invite.status !== INVITE_STATUS.ACCEPTED && invite.expiresAt > nowIso).length,
        completionPercent: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
        overdue: items.filter((item) => item.isOverdue).length,
        pendingReviews,
        deactivated: users.filter((person) => person.status !== 'active').length,
      },
    };
  }

  if (viewer.role === ROLES.MANAGER) {
    return {
      ...base,
      counts: {
        trainees: rows.length,
        // The different trainers of the team's trainees.
        trainers: new Set(trainees.map((person) => person.trainerId).filter(Boolean)).size,
        activeCourses: rows.reduce((sum, row) => sum + row.activeCourses, 0),
        behindSchedule: rows.filter((row) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
        upcomingDeadlines: deadlines.filter((deadline) => !deadline.isOverdue).length,
        completedCourses: rows.reduce((sum, row) => sum + row.completedCourses, 0),
        pendingAssessments: pendingReviews,
      },
    };
  }

  // Trainer.
  const mine = courses.filter((course) => course.trainerId === viewer.id);
  return {
    ...base,
    counts: {
      trainees: rows.length,
      groups: groups.filter((group) => group.ownerId === viewer.id && group.status === 'active').length,
      courses: mine.length,
      publishedCourses: mine.filter((course) => course.status === COURSE_STATUS.PUBLISHED).length,
      activePaths,
      pendingReviews,
    },
  };
}

/**
 * GET /api/workspace/catalogue?search=&categoryId=
 * The published courses, with how many trainees in the viewer's scope have each one.
 * 200: { items: [{ id, title, description, categoryId, categoryLabel, level, durationMinutes, lessonCount, trainer,
 *        assignedCount, completedCount, permissions: { canAssign, canEdit } }], categories: [{ id, label }] }
 * 403: FORBIDDEN (trainees)
 */
export async function listCatalogue({ search = '', categoryId = '' } = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], STAFF_ONLY);
  const scope = new Set((peopleVisibleTo(viewer) ?? []).filter(isTrainee).map((person) => person.id));
  // The viewer can assign a course to somebody (an active trainee they manage).
  const canAssignAny = (peopleVisibleTo(viewer) ?? []).some((person) => canAssignCourse(viewer, person));
  const words = String(search).trim().toLowerCase();
  const published = courses.filter((course) => course.status === COURSE_STATUS.PUBLISHED);
  const items = published
    .filter((course) => !categoryId || course.categoryId === categoryId)
    .filter((course) => !words || `${course.title} ${course.description ?? ''}`.toLowerCase().includes(words))
    .map((course) => {
      const rows = enrollments.filter((row) => row.courseId === course.id && scope.has(row.userId));
      return {
        id: course.id,
        title: course.title,
        description: course.description ?? '',
        categoryId: course.categoryId,
        categoryLabel: categoryLabelOf(course.categoryId),
        level: course.level ?? null,
        durationMinutes: course.durationMinutes,
        lessonCount: course.lessonCount,
        trainer: refOf(course.trainerId),
        assignedCount: rows.length,
        completedCount: rows.filter((row) => row.completedAt).length,
        permissions: { canAssign: canAssignAny, canEdit: canManageCourse(viewer, course) },
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  const categories = [...new Map(published.map((course) => [course.categoryId, { id: course.categoryId, label: categoryLabelOf(course.categoryId) }])).values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  return { items, total: items.length, categories };
}

/**
 * GET /api/workspace/staff?role=trainer|manager
 * trainer rows: { id, name, email, jobTitle, department, status, traineeCount, myTraineeCount, courseCount, groupCount, pendingReviews }
 * manager rows: { id, name, email, jobTitle, department, status, teamSize, traineeCount }
 * Admin: both lists. Manager: the trainer list (read only; myTraineeCount = trainees of the manager's team).
 * 403: FORBIDDEN (trainers, trainees; managers asking for the manager list)
 */
export async function listStaff(role) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  if (role === ROLES.MANAGER) requireRole(viewer, [ROLES.ADMIN], 'Only an admin can see the list of managers.');
  else requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER], 'Only admins and managers can see the list of trainers.');
  if (role !== ROLES.MANAGER && role !== ROLES.TRAINER) role = ROLES.TRAINER;
  // The trainees of the viewer's scope (a manager's team).
  const scope = new Set((peopleVisibleTo(viewer) ?? []).filter(isTrainee).map((person) => person.id));
  const items = users
    // A manager sees only active trainers; an admin sees deactivated ones too.
    .filter((person) => person.role === role && (viewer.role === ROLES.ADMIN || person.status === 'active'))
    .map((person) => {
      const base = { id: person.id, name: person.name, email: person.email, jobTitle: person.jobTitle, department: departmentOf(person), status: person.status };
      if (role === ROLES.MANAGER) {
        const team = users.filter((candidate) => candidate.managerId === person.id && candidate.status === 'active');
        return { ...base, teamSize: team.length, traineeCount: team.filter(isTrainee).length };
      }
      const trainees = users.filter((candidate) => candidate.trainerId === person.id && candidate.status === 'active');
      const mine = new Set(courses.filter((course) => course.trainerId === person.id).map((course) => course.id));
      return {
        ...base,
        traineeCount: trainees.length,
        myTraineeCount: trainees.filter((candidate) => scope.has(candidate.id)).length,
        courseCount: courses.filter((course) => course.trainerId === person.id && course.status === COURSE_STATUS.PUBLISHED).length,
        groupCount: groups.filter((group) => group.ownerId === person.id && group.status === 'active').length,
        pendingReviews: submissions.filter((row) => row.status === REVIEW_STATUS.PENDING && (mine.has(row.courseId) || trainees.some((candidate) => candidate.id === row.userId))).length,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { items, total: items.length };
}

/**
 * GET /api/workspace/trainees/:userId
 * The parts of a trainee profile that the workspace adds to GET /api/users/:userId/profile.
 * 200: { person: { id, role, status, trainerInstruction, trainerAssignedAt, trainerAssignedBy },
 *        groups: [{ id, name, status }],
 *        path: the path state (items top to bottom, current, completedCount, total) or null for staff,
 *        courses: [{ ...enrollment, sourceLabel, groupName, pathState, position }] (in path order),
 *        permissions: { canAssignTrainer, canAssignCourse, canEditPath, canChangeResources } }
 * 403: FORBIDDEN (trainees)   404: USER_NOT_FOUND
 */
export async function getTraineeWorkspaceInfo(userId) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], STAFF_ONLY);
  // 404 when the person does not exist or is not visible to the viewer.
  const person = findVisibleUser(viewer, userId);
  const now = new Date();
  // Only trainees have a learning path (buildPathState makes one from the assignments the first time).
  const path = isTrainee(person) ? buildPathState(person, now) : null;
  const courses = (path?.items ?? []).map((item) => ({
    ...item.enrollment,
    position: item.position,
    pathState: item.state,
    groupName: item.groupName,
    // "Group: Full Stack Batch A" for a group course; else "Assigned", "Mandatory", ...
    sourceLabel: item.groupName ? `Group: ${item.groupName}` : (ENROLLMENT_SOURCE_LABELS[item.enrollment.source] ?? item.enrollment.source),
  }));
  const canChange = canAssignCourse(viewer, person);
  return {
    person: {
      id: person.id,
      role: person.role,
      status: person.status,
      trainerInstruction: person.trainerInstruction ?? '',
      trainerAssignedAt: person.trainerAssignedAt ?? null,
      trainerAssignedBy: refOf(person.trainerAssignedById),
    },
    groups: groups.filter((group) => group.memberIds.includes(person.id)).map((group) => ({ id: group.id, name: group.name, status: group.status })),
    path,
    courses,
    permissions: {
      canAssignTrainer: canAssignTrainer(viewer, person),
      canAssignCourse: canChange,
      canEditPath: canChange,
      canChangeResources: canChange,
    },
  };
}
