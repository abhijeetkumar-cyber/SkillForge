// The review statuses.
import { REVIEW_STATUS } from '@/constants/courses';
// The role values.
import { ROLES } from '@/constants/roles';
// The learner statuses.
import { LEARNER_STATUS, LEARNER_STATUS_LABELS } from '@/constants/training';
// The tables.
import { courses } from '@/data/courses';
import { departments } from '@/data/departments';
import { enrollments } from '@/data/enrollments';
import { submissions } from '@/data/submissions';
import { users } from '@/data/users';
// Fake network time.
import { wait } from '@/lib/wait';
// The role check.
import { requireRole } from '@/services/accessRules';
// The logged-in user of this request.
import { requireRequestUser } from '@/services/mockSession';
// The trainee rows of the supervision directory.
import { supervisedTrainees, toTraineeRow } from '@/services/supervisionService';

/*
 * Mock of the reports API (Phase 2: Express + Prisma; SQL GROUP BY queries).
 *   GET /api/reports?departmentId=&trainerId=&courseId=&status=   getReports(filters)
 * Tables only (no charts). The page can download each table as a CSV file.
 * Scope: an admin sees every trainee, a manager their team, a trainer their trainees.
 */

// Fake network time, in milliseconds.
const LATENCY_MS = 450;

/** The percent of part in whole, rounded; 0 when whole is 0. */
function percent(part, whole) {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/**
 * GET /api/reports?departmentId=&trainerId=&courseId=&status=
 * 200: {
 *   totals: { trainees, assigned, completed, completionPercent, overdue, fallingBehind, pendingReviews },
 *   trainees:    [{ id, name, department, trainer, manager, totalCourses, completedCourses, overdueCourses, progressPercent, pendingReviews, status, statusLabel, lastActivityAt }],
 *   courses:     [{ id, title, assigned, completed, inProgress, notStarted, overdue, completionPercent, averageScore }],
 *   departments: [{ id, name, trainees, assigned, completed, overdue, completionPercent }],
 *   trainers:    [{ id, name, trainees, fallingBehind, pendingReviews, completionPercent }],
 *   filters:     { departments, trainers, courses, statuses }
 * }
 * 403: FORBIDDEN (trainees)
 */
export async function getReports(filters = {}) {
  const viewer = requireRequestUser();
  await wait(LATENCY_MS);
  requireRole(viewer, [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], 'Only staff can see reports.');
  const now = new Date();
  const nowIso = now.toISOString();
  // Every trainee in scope, as a directory row (active and deactivated: history counts).
  const everyone = supervisedTrainees(viewer).map((person) => ({ person, row: toTraineeRow(person, now) }));
  // Apply the filters to the people.
  const chosen = everyone
    .filter(({ row }) => !filters.departmentId || row.department?.id === filters.departmentId)
    .filter(({ row }) => !filters.trainerId || row.trainer?.id === filters.trainerId)
    .filter(({ row }) => !filters.courseId || row.courseIds.includes(filters.courseId))
    .filter(({ row }) => !filters.status || row.status === filters.status);
  const ids = new Set(chosen.map(({ person }) => person.id));
  // The enrollments of the chosen people (one course when the course filter is set).
  const rows = enrollments.filter((row) => ids.has(row.userId) && (!filters.courseId || row.courseId === filters.courseId));
  const isOverdue = (row) => !row.completedAt && row.dueDate && row.dueDate < nowIso;
  const pending = submissions.filter((row) => ids.has(row.userId) && row.status === REVIEW_STATUS.PENDING);

  // One row per course.
  const courseRows = [...new Set(rows.map((row) => row.courseId))]
    .map((courseId) => {
      const course = courses.find((candidate) => candidate.id === courseId);
      const list = rows.filter((row) => row.courseId === courseId);
      const completed = list.filter((row) => row.completedAt).length;
      const started = list.filter((row) => !row.completedAt && (row.startedAt || row.completedLessonCount > 0)).length;
      const scores = list.map((row) => row.quizScore).filter((score) => typeof score === 'number');
      return {
        id: courseId,
        title: course?.title ?? 'Deleted course',
        assigned: list.length,
        completed,
        inProgress: started,
        notStarted: list.length - completed - started,
        overdue: list.filter(isOverdue).length,
        completionPercent: percent(completed, list.length),
        averageScore: scores.length === 0 ? null : Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  // One row per department of the chosen people.
  const departmentRows = departments
    .map((department) => {
      const people = chosen.filter(({ person }) => person.departmentId === department.id).map(({ person }) => person.id);
      const list = rows.filter((row) => people.includes(row.userId));
      const completed = list.filter((row) => row.completedAt).length;
      return { id: department.id, name: department.name, trainees: people.length, assigned: list.length, completed, overdue: list.filter(isOverdue).length, completionPercent: percent(completed, list.length) };
    })
    .filter((row) => row.trainees > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  // One row per trainer of the chosen people.
  const trainerIds = [...new Set(chosen.map(({ person }) => person.trainerId).filter(Boolean))];
  const trainerRows = trainerIds
    .map((trainerId) => {
      const trainer = users.find((candidate) => candidate.id === trainerId);
      const people = chosen.filter(({ person }) => person.trainerId === trainerId);
      const list = rows.filter((row) => people.some(({ person }) => person.id === row.userId));
      const completed = list.filter((row) => row.completedAt).length;
      return {
        id: trainerId,
        name: trainer?.name ?? 'Unknown trainer',
        trainees: people.length,
        fallingBehind: people.filter(({ row }) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
        pendingReviews: pending.filter((row) => people.some(({ person }) => person.id === row.userId)).length,
        completionPercent: percent(completed, list.length),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const completed = rows.filter((row) => row.completedAt).length;
  const unique = (list) => [...new Map(list.filter(Boolean).map((entry) => [entry.id, entry])).values()].sort((a, b) => a.name.localeCompare(b.name));
  return {
    totals: {
      trainees: chosen.length,
      assigned: rows.length,
      completed,
      completionPercent: percent(completed, rows.length),
      overdue: rows.filter(isOverdue).length,
      fallingBehind: chosen.filter(({ row }) => row.status === LEARNER_STATUS.FALLING_BEHIND).length,
      pendingReviews: pending.length,
    },
    trainees: chosen
      .map(({ row }) => ({
        id: row.id,
        name: row.name,
        department: row.department,
        trainer: row.trainer,
        manager: row.manager,
        totalCourses: row.totalCourses,
        completedCourses: row.completedCourses,
        overdueCourses: row.overdueCourses,
        progressPercent: row.progressPercent,
        pendingReviews: row.pendingReviews,
        status: row.status,
        statusLabel: row.statusLabel,
        lastActivityAt: row.lastActivityAt,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    courses: courseRows,
    departments: departmentRows,
    trainers: trainerRows,
    filters: {
      departments: unique(everyone.map(({ row }) => row.department)),
      trainers: unique(everyone.map(({ row }) => row.trainer)),
      courses: unique(
        [...new Set(everyone.flatMap(({ row }) => row.courseIds))].map((id) => {
          const course = courses.find((candidate) => candidate.id === id);
          return course ? { id: course.id, name: course.title } : null;
        }),
      ),
      statuses: Object.values(LEARNER_STATUS).map((value) => ({ id: value, name: LEARNER_STATUS_LABELS[value] })),
    },
  };
}
