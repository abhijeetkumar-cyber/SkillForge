// The kinds of learning activity, to count them for each course.
import { ACTIVITY_TYPES } from '@/constants/learning';
// The topic names (courses use the same topics as learning resources).
import { RESOURCE_TOPICS, RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// The enrollment and certificate statuses.
import { CERTIFICATE_STATUS, ENROLLMENT_STATUS } from '@/constants/training';
// The course statuses (draft, published, archived) and level names.
import { COURSE_LEVEL_LABELS, COURSE_STATUS } from '@/constants/courses';
// The mock tables.
import { courseActivities, courseChapters } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { enrollments } from '@/data/enrollments';
import { users } from '@/data/users';
import { certificates } from '@/data/certificates';
// wait() imitates network time.
import { wait } from '@/lib/wait';
// The error every service throws.
import { ApiError } from '@/services/apiError';
// The saved activity completions of a person.
import { allCompletionsOf } from '@/services/activityProgressStore';
// The logged-in user of this "request", or a 401 error.
import { requireRequestUser } from '@/services/mockSession';
// The same enrollment shape and training numbers as the profile page.
import { toPublicEnrollment, trainingOf } from '@/services/profileService';
// The ladder order, the ladder itself and its lock (shared with courseLearningService).
import { buildLadder, requireLadderReached, sortForLadder } from '@/services/courseLadder';

/*
 * Mock of the course catalogue and dashboard API (Phase 2: Express + Prisma):
 *   GET /api/courses                   getCourseCatalog()
 *   GET /api/courses/:courseId         getCourseDetails(courseId)
 *   GET /api/users/me/dashboard        getMyDashboard()
 *
 * Each course carries "pathStatus", the place it has on the learner's pathway:
 *   completed  the enrollment has a completion date (saved by the service, never by an animation)
 *   current    the first open course of the learner (the snake waits here)
 *   upcoming   enrolled, not started or later in the queue
 *   locked     not assigned: browse only. Only the learner's manager or trainer can assign it
 *              (enrollmentService.assignCourse). Nobody enrolls themselves.
 */

/** The trainer of a course as a small public object, or null. */
function trainerOf(course) {
  const trainer = users.find((candidate) => candidate.id === course.trainerId);
  // Only safe fields: no email, no password.
  return trainer ? { id: trainer.id, name: trainer.name, jobTitle: trainer.jobTitle, avatarUrl: trainer.avatarUrl } : null;
}

/** How many activities of each kind a course has, like { lesson: 3, video: 1, quiz: 1, assignment: 1 }. */
function activityCountsOf(courseId) {
  // Start every kind at 0, then add one for each activity of the course.
  const counts = Object.fromEntries(Object.values(ACTIVITY_TYPES).map((type) => [type, 0]));
  for (const activity of courseActivities) if (activity.courseId === courseId) counts[activity.type] += 1;
  return counts;
}

/** The chapters of a course in order. */
function chaptersOf(courseId) {
  return courseChapters.filter((chapter) => chapter.courseId === courseId).sort((a, b) => a.order - b.order);
}

/** One course as the catalogue sends it, with the learner's enrollment (or null). */
function toCatalogCourse(course, enrollment) {
  return {
    id: course.id,
    title: course.title,
    categoryId: course.categoryId,
    categoryLabel: RESOURCE_TOPIC_LABELS[course.categoryId] ?? course.categoryId,
    lessonCount: course.lessonCount,
    durationMinutes: course.durationMinutes,
    chapterCount: chaptersOf(course.id).length,
    activityCounts: activityCountsOf(course.id),
    trainer: trainerOf(course),
    certificateValidMonths: course.certificateValidMonths ?? null,
    description: course.description ?? '',
    level: course.level ?? null,
    levelLabel: COURSE_LEVEL_LABELS[course.level] ?? null,
    objectives: course.objectives ?? [],
    prerequisites: course.prerequisites ?? '',
    thumbnailFileId: course.thumbnailFileId ?? null,
    // The learner's enrollment, in the same shape as the profile page, or null.
    enrollment,
    // Filled in by withPathStatus().
    pathStatus: null,
  };
}

/**
 * Give each course its place on the pathway and sort them in ladder order (courseLadder.js):
 * completed (oldest first), then the open courses by due date and assigned date, then the
 * courses nobody assigned (locked: browse only) by topic.
 */
function withPathStatus(items) {
  // The enrolled courses in ladder order (courseLadder.js): completed first, then due date, then assigned date.
  const ladder = sortForLadder(items.filter((item) => item.enrollment).map((item) => item.enrollment));
  // The place of each enrolled course on the ladder, by course id.
  const ladderIndex = new Map(ladder.map((enrollment, index) => [enrollment.course.id, index]));
  // The first open course: the current one (the snake waits there).
  const currentId = ladder.find((enrollment) => enrollment.status !== ENROLLMENT_STATUS.COMPLETED)?.course.id ?? null;
  // The topic order of the catalogue, for the courses nobody assigned.
  const topicIndex = new Map(RESOURCE_TOPICS.map((topic, index) => [topic.id, index]));

  return items
    .map((item) => {
      // Not assigned: locked (browse only).
      let pathStatus = 'locked';
      if (item.enrollment?.status === ENROLLMENT_STATUS.COMPLETED) pathStatus = 'completed';
      else if (item.id === currentId) pathStatus = 'current';
      else if (item.enrollment) pathStatus = 'upcoming';
      return { ...item, pathStatus };
    })
    .sort((a, b) => {
      // Assigned courses first, in ladder order.
      const aIndex = ladderIndex.get(a.id) ?? Infinity;
      const bIndex = ladderIndex.get(b.id) ?? Infinity;
      if (aIndex !== bIndex) return aIndex - bIndex;
      // Then the rest by topic, then by title.
      return (topicIndex.get(a.categoryId) ?? 99) - (topicIndex.get(b.categoryId) ?? 99) || a.title.localeCompare(b.title);
    });
}

/** The public enrollments of a person, by course id. */
function enrollmentsByCourse(userId, now) {
  return new Map(
    enrollments.filter((row) => row.userId === userId).map((row) => [row.courseId, toPublicEnrollment(row, now)]),
  );
}

/**
 * Mock GET /api/courses: every course, with the learner's enrollment, in journey order.
 * 200: { items: [course], summary: { total, enrolled, completed, inProgress } }
 */
export async function getCourseCatalog() {
  const user = requireRequestUser();
  await wait(400);
  // One "now" for the whole request.
  const now = new Date();
  const mine = enrollmentsByCourse(user.id, now);
  // Published courses, and any course the learner already has (an archived one stays in their list).
  // Drafts are only in the trainer's course builder.
  const listed = courses.filter((course) => course.status === COURSE_STATUS.PUBLISHED || mine.has(course.id));
  const items = withPathStatus(listed.map((course) => toCatalogCourse(course, mine.get(course.id) ?? null)));
  return {
    items,
    summary: {
      total: items.length,
      enrolled: items.filter((item) => item.enrollment).length,
      completed: items.filter((item) => item.pathStatus === 'completed').length,
      inProgress: items.filter((item) => item.enrollment?.status === ENROLLMENT_STATUS.IN_PROGRESS).length,
    },
  };
}

/**
 * Mock GET /api/courses/:courseId: one course with its trainer, chapter outline and the
 * learner's enrollment. Everyone who is logged in can read the outline (browse only);
 * only people the course was assigned to can open the activities, and only until the
 * course is completed (see courseLearningService).
 * 200: { course, chapters: [{ id, title, order, activities: [{ id, type, title, minutes }] }],
 *        enrollment, certificate, permissions }
 * 404: COURSE_NOT_FOUND
 */
export async function getCourseDetails(courseId) {
  const user = requireRequestUser();
  await wait(350);
  const course = courses.find((candidate) => candidate.id === courseId);
  const enrollment = course ? (enrollmentsByCourse(user.id, new Date()).get(course.id) ?? null) : null;
  // A draft, or an archived course the learner does not have, answers like a missing course.
  if (!course || (course.status !== COURSE_STATUS.PUBLISHED && !enrollment)) {
    throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
  }
  // A trainee opens the courses of the ladder in order: a course above the current rung answers 403 COURSE_LOCKED.
  requireLadderReached(user, course.id);
  // A completed course is locked: the learner sees the result, not the activities.
  const isCompleted = enrollment?.status === ENROLLMENT_STATUS.COMPLETED;
  // The certificate of a completed course, or null.
  const certificateRow = isCompleted ? certificates.find((row) => row.userId === user.id && row.courseId === course.id) : null;
  return {
    course: toCatalogCourse(course, enrollment),
    // The outline: titles and kinds only (no lesson text, no quiz answers).
    chapters: chaptersOf(course.id).map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      order: chapter.order,
      // The "Final assessment" chapter (the final quiz, then the final assignment).
      isFinal: Boolean(chapter.isFinal),
      activities: courseActivities
        .filter((activity) => activity.chapterId === chapter.id)
        .sort((a, b) => a.order - b.order)
        .map((activity) => ({ id: activity.id, type: activity.type, title: activity.title, minutes: activity.minutes })),
    })),
    enrollment,
    // The certificate as { id, issuedAt, expiresAt }, or null.
    certificate: certificateRow ? { id: certificateRow.id, issuedAt: certificateRow.issuedAt, expiresAt: certificateRow.expiresAt } : null,
    permissions: {
      // The course was assigned to the learner, so it has their progress.
      canLearn: Boolean(enrollment),
      // Activities open only while the course is assigned and not completed.
      canOpenActivities: Boolean(enrollment) && !isCompleted,
      // true for a completed course: the page shows the locked "Completed" state.
      isCompleted,
    },
  };
}

/** The notices of the notice board, made from real training dates. Most urgent first. */
function noticesOf(items, certificateItems, now) {
  const notices = [];
  // Overdue courses.
  for (const item of items.filter((entry) => entry.isOverdue)) {
    notices.push({ id: `overdue-${item.id}`, tone: 'danger', title: 'Overdue', text: `${item.course.title} was due ${item.dueDate.slice(0, 10)}.`, courseId: item.course.id, date: item.dueDate });
  }
  // Courses due soon.
  for (const item of items.filter((entry) => entry.isDueSoon)) {
    notices.push({ id: `due-${item.id}`, tone: 'warning', title: 'Due soon', text: `${item.course.title} is due ${item.dueDate.slice(0, 10)}.`, courseId: item.course.id, date: item.dueDate });
  }
  // Certificates that expire soon or have expired.
  for (const certificate of certificateItems.filter((entry) => entry.status !== CERTIFICATE_STATUS.ACTIVE)) {
    const expired = certificate.status === CERTIFICATE_STATUS.EXPIRED;
    notices.push({
      id: `cert-${certificate.id}`,
      tone: expired ? 'danger' : 'warning',
      title: expired ? 'Certificate expired' : 'Certificate expires soon',
      text: `${certificate.course.title} · ${expired ? 'expired' : 'expires'} ${certificate.expiresAt.slice(0, 10)}.`,
      courseId: certificate.course.id,
      date: certificate.expiresAt,
    });
  }
  // Courses assigned in the last 14 days.
  const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString();
  for (const item of items.filter((entry) => entry.assignedAt && entry.assignedAt >= twoWeeksAgo && entry.status !== ENROLLMENT_STATUS.COMPLETED)) {
    notices.push({
      id: `new-${item.id}`,
      tone: 'info',
      title: 'New course for you',
      text: `${item.assignedBy?.name ?? 'Your company'} assigned ${item.course.title}.`,
      courseId: item.course.id,
      date: item.assignedAt,
    });
  }
  // Danger first, then warnings, then news.
  const rank = { danger: 0, warning: 1, info: 2 };
  return notices.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

/** The newest completed activities of a person, with the activity and course names. */
function recentActivityOf(userId, limit) {
  return allCompletionsOf(userId)
    .slice(0, limit)
    .map((row) => {
      const activity = courseActivities.find((candidate) => candidate.id === row.activityId);
      const course = courses.find((candidate) => candidate.id === row.courseId);
      return {
        id: `${row.courseId}:${row.activityId}`,
        activity: { id: row.activityId, type: activity?.type ?? null, title: activity?.title ?? 'Activity' },
        course: { id: row.courseId, title: course?.title ?? 'Course' },
        completedAt: row.completedAt,
        score: row.score,
        xp: row.xp,
      };
    });
}

/**
 * Mock GET /api/users/me/dashboard: the learner's home base, in one request.
 * 200: { user, summary, courses (journey order, enrolled only), notices, recentActivity, comingUp, xp }
 */
export async function getMyDashboard() {
  const user = requireRequestUser();
  await wait(450);
  const now = new Date();
  // The same numbers as the profile page.
  const { items, certificateItems, summary } = trainingOf(user, now);
  // The enrolled courses as pathway checkpoints, in journey order.
  const enrolledCourses = withPathStatus(
    items.map((item) => toCatalogCourse(courses.find((course) => course.id === item.course.id), item)),
  );
  // The open courses with a due date, nearest first.
  const comingUp = items
    .filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED && item.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5)
    .map((item) => ({ id: item.id, course: { id: item.course.id, title: item.course.title }, dueDate: item.dueDate, isOverdue: item.isOverdue, isDueSoon: item.isDueSoon, progressPercent: item.progressPercent }));
  return {
    user: { id: user.id, name: user.name, jobTitle: user.jobTitle, avatarUrl: user.avatarUrl, role: user.role },
    summary,
    // The XP of every checked activity.
    xp: allCompletionsOf(user.id).reduce((sum, row) => sum + row.xp, 0),
    courses: enrolledCourses,
    notices: noticesOf(items, certificateItems, now),
    recentActivity: recentActivityOf(user.id, 6),
    comingUp,
  };
}

/**
 * Mock GET /api/users/me/course-ladder: the logged-in person's assigned courses as ladder rungs,
 * bottom first (see courseLadder.js for the order).
 * 200: { rungs: [{ id, enrollmentId, title, status: completed | current | upcoming, isOverdue, dueDate,
 *                  assignedAt, assignedBy, completedAt, score, progressPercent, lockedReason }],
 *        position, total, current: { id, title } | null }
 * position is the index of the current rung (the number of completed rungs). The snake shows it;
 * it only moves when this saved number changes.
 */
export async function getMyCourseLadder() {
  const user = requireRequestUser();
  await wait(350);
  return buildLadder(user, new Date());
}
