// The kinds of learning activity, to count them for each course.
import { ACTIVITY_TYPES } from '@/constants/learning';
// The topic names (courses use the same topics as learning resources).
import { RESOURCE_TOPICS, RESOURCE_TOPIC_LABELS } from '@/constants/resources';
// The enrollment and certificate statuses.
import { CERTIFICATE_STATUS, ENROLLMENT_STATUS } from '@/constants/training';
// The mock tables.
import { courseActivities, courseChapters } from '@/data/courseActivities';
import { courses } from '@/data/courses';
import { enrollments } from '@/data/enrollments';
import { users } from '@/data/users';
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
 *   locked     not enrolled: only an admin or a manager can assign it (no self sign-up yet)
 */

// The place of each status in the journey order.
const JOURNEY_ORDER = { completed: 0, current: 1, upcoming: 2, locked: 3 };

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
    // The learner's enrollment, in the same shape as the profile page, or null.
    enrollment,
    // Filled in by withPathStatus().
    pathStatus: null,
  };
}

/**
 * Give each course its place on the pathway and sort them in journey order:
 * completed (oldest first), then the current course, then the rest of the queue, then locked.
 */
function withPathStatus(items) {
  // The open courses in queue order: overdue first, then started ones, then by due date.
  const open = items
    .filter((item) => item.enrollment && item.enrollment.status !== ENROLLMENT_STATUS.COMPLETED)
    .sort(
      (a, b) =>
        Number(b.enrollment.isOverdue) - Number(a.enrollment.isOverdue) ||
        b.enrollment.progressPercent - a.enrollment.progressPercent ||
        (a.enrollment.dueAt ?? '9999').localeCompare(b.enrollment.dueAt ?? '9999'),
    );
  // The first open course is the current one.
  const currentId = open[0]?.id ?? null;
  // The place of each open course in the queue.
  const queueIndex = new Map(open.map((item, index) => [item.id, index]));
  // The place of each topic, to group the locked courses.
  const topicIndex = new Map(RESOURCE_TOPICS.map((topic, index) => [topic.id, index]));

  return items
    .map((item) => {
      let pathStatus = 'locked';
      if (item.enrollment?.status === ENROLLMENT_STATUS.COMPLETED) pathStatus = 'completed';
      else if (item.id === currentId) pathStatus = 'current';
      else if (item.enrollment) pathStatus = 'upcoming';
      return { ...item, pathStatus };
    })
    .sort((a, b) => {
      // First by the journey order of the status.
      const byStatus = JOURNEY_ORDER[a.pathStatus] - JOURNEY_ORDER[b.pathStatus];
      if (byStatus !== 0) return byStatus;
      // Completed: the oldest completion first, so the snake's trail reads in time order.
      if (a.pathStatus === 'completed') return a.enrollment.completedAt.localeCompare(b.enrollment.completedAt);
      // Upcoming: the queue order.
      if (a.pathStatus === 'upcoming') return queueIndex.get(a.id) - queueIndex.get(b.id);
      // Locked: grouped by topic, then by title.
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
  const items = withPathStatus(courses.map((course) => toCatalogCourse(course, mine.get(course.id) ?? null)));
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
 * learner's enrollment. Everyone who is logged in can read the outline; only enrolled
 * people can open the activities (see courseLearningService).
 * 200: { course, chapters: [{ id, title, order, activities: [{ id, type, title, minutes }] }], enrollment, permissions }
 * 404: COURSE_NOT_FOUND
 */
export async function getCourseDetails(courseId) {
  const user = requireRequestUser();
  await wait(350);
  const course = courses.find((candidate) => candidate.id === courseId);
  if (!course) throw new ApiError({ status: 404, code: 'COURSE_NOT_FOUND', message: 'This course does not exist.' });
  const enrollment = enrollmentsByCourse(user.id, new Date()).get(course.id) ?? null;
  return {
    course: toCatalogCourse(course, enrollment),
    // The outline: titles and kinds only (no lesson text, no quiz answers).
    chapters: chaptersOf(course.id).map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      order: chapter.order,
      activities: courseActivities
        .filter((activity) => activity.chapterId === chapter.id)
        .sort((a, b) => a.order - b.order)
        .map((activity) => ({ id: activity.id, type: activity.type, title: activity.title, minutes: activity.minutes })),
    })),
    enrollment,
    permissions: {
      // Only enrolled people open activities and get credit.
      canLearn: Boolean(enrollment),
    },
  };
}

/** The notices of the notice board, made from real training dates. Most urgent first. */
function noticesOf(items, certificateItems, now) {
  const notices = [];
  // Overdue courses.
  for (const item of items.filter((entry) => entry.isOverdue)) {
    notices.push({ id: `overdue-${item.id}`, tone: 'danger', title: 'Overdue', text: `${item.course.title} was due ${item.dueAt.slice(0, 10)}.`, courseId: item.course.id, date: item.dueAt });
  }
  // Courses due soon.
  for (const item of items.filter((entry) => entry.isDueSoon)) {
    notices.push({ id: `due-${item.id}`, tone: 'warning', title: 'Due soon', text: `${item.course.title} is due ${item.dueAt.slice(0, 10)}.`, courseId: item.course.id, date: item.dueAt });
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
    .filter((item) => item.status !== ENROLLMENT_STATUS.COMPLETED && item.dueAt)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .slice(0, 5)
    .map((item) => ({ id: item.id, course: { id: item.course.id, title: item.course.title }, dueAt: item.dueAt, isOverdue: item.isOverdue, isDueSoon: item.isDueSoon, progressPercent: item.progressPercent }));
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
