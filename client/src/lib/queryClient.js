// QueryClient is the class that holds TanStack Query's cache and settings.
import { QueryClient } from '@tanstack/react-query';

/**
 * The one TanStack Query cache of the app. Pages read server data with
 * useQuery() and change it with useMutation(); this object remembers the
 * answers, so a page that opens again shows its data at once.
 */
// Create the cache once and export it, so main.jsx can hand it to <QueryClientProvider>
// and any file can use it, for example to refresh data after a change.
export const queryClient = new QueryClient({
  // Settings that every query and mutation gets unless it sets its own.
  defaultOptions: {
    // Settings for useQuery().
    queries: {
      // Data counts as fresh for one minute: no new request in that time.
      // 60_000 is 60000 milliseconds. The "_" only makes the number easier to read.
      staleTime: 60_000,
      // Try again after a network or server error (5xx), at most twice.
      // Never try again after a 4xx error: the answer will not change.
      // TanStack Query calls this function after each failed attempt.
      retry: (failureCount, error) => {
        // True when the HTTP status is between 400 and 499, such as 404 Not Found.
        // "?." avoids a crash when the error has no status (a network error).
        const isClientError = error?.status >= 400 && error?.status < 500;
        // Retry only for other errors, and only while fewer than 2 attempts have failed.
        return !isClientError && failureCount < 2;
      },
    },
  },
});

/** The keys that name each kind of data in the cache. */
// A query key is an array. Keeping them all here avoids typos, and lets one call
// like invalidateQueries({ queryKey: queryKeys.people }) refresh every matching entry.
export const queryKeys = {
  // The list of learning resources.
  resources: ['resources'],
  // The list of departments.
  departments: ['departments'],
  // Whether file storage (for uploads) is connected.
  storageStatus: ['storage-status'],
  // The list of people (users).
  people: ['users'],
  // One cache entry for each person: ['users', 'usr_employee_01', 'profile'].
  // It is a function, because the key depends on which user we want.
  // It starts with 'users', so refreshing queryKeys.people refreshes every profile too.
  profile: (userId) => ['users', userId, 'profile'],
  // Every career track in short form (the path explorer).
  careerTracks: ['career-tracks'],
  // One learning path. "mine" is the user's own path when no track id is given.
  learningPath: (trackId) => ['learning-path', trackId ?? 'mine'],
  // The learner dashboard (stats, notices, recent activity, the pathway of enrolled courses).
  dashboard: ['dashboard'],
  // The trainee dashboard in one request (path summary, continue learning, due work). Under 'dashboard'.
  learningHome: ['dashboard', 'learning-home'],
  // The trainee's own learning path (the /path page). Under 'dashboard' too, so one refresh updates both.
  myPath: ['dashboard', 'my-path'],
  // The trainee's own personal resources (PDFs, videos and links from the trainer and manager).
  myResources: (userId) => ['users', userId, 'trainee-resources'],
  // The logged-in person's course ladder (trainees).
  courseLadder: ['course-ladder'],
  // Every course with the learner's enrollment (the course world).
  courseCatalog: ['courses'],
  // One course page: ['courses', 'crs_posh']. It starts with 'courses', so refreshing
  // queryKeys.courseCatalog refreshes every course page too.
  courseDetails: (courseId) => ['courses', courseId],
  // The learner's activities and progress in one course: ['courses', 'crs_posh', 'learning'].
  courseLearning: (courseId) => ['courses', courseId, 'learning'],
  // One opened activity (lesson text, video points, quiz questions without answers).
  courseActivity: (activityId) => ['course-activity', activityId],
  // A filtered people list: ['users', 'list', { role, departmentId, search }].
  // It starts with 'users', so refreshing queryKeys.people refreshes every list too.
  peopleList: (filters) => ['users', 'list', filters],
  // The admin overview numbers. Under 'users' as well, so a change to people refreshes it.
  adminOverview: ['users', 'overview'],
  // The admin's invite list.
  invites: ['invites'],
  // The trainers a manager can pick, and the managers the invite form can pick.
  // They start with 'users', so refreshing queryKeys.people refreshes them too.
  trainers: ['users', 'role', 'trainer'],
  managers: ['users', 'role', 'manager'],
  // The catalogue with each course's state for one trainee (the "Assign course" modal).
  assignableCourses: (userId) => ['users', userId, 'assignable-courses'],
  // The course builder: every key starts with 'manage-courses', so one refresh updates them all.
  managedCourses: (filters) => ['manage-courses', 'list', filters],
  managedCourseLists: ['manage-courses', 'list'],
  // One course in the builder: ['manage-courses', 'crs_posh', 'draft'] or [..., 'live'].
  managedCourse: (courseId, version = 'draft') => ['manage-courses', courseId, version],
  managedCourseAll: (courseId) => ['manage-courses', courseId],
  // Who has a course (the course page of a trainer).
  courseAssignments: (courseId) => ['manage-courses', courseId, 'assignments'],
  // The trainer's overview numbers.
  trainerOverview: ['manage-courses', 'trainer-overview'],
  // The trainees a manager or trainer may assign courses to.
  assignableTrainees: ['users', 'assignable-trainees'],
  // The supervision list with its filters.
  supervision: (filters) => ['users', 'supervision', filters],
  // A stored file's URL (object URL in Phase 1).
  fileUrl: (fileId) => ['files', fileId],
};
