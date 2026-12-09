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
  // Every course with the learner's enrollment (the course world).
  courseCatalog: ['courses'],
  // One course page: ['courses', 'crs_posh']. It starts with 'courses', so refreshing
  // queryKeys.courseCatalog refreshes every course page too.
  courseDetails: (courseId) => ['courses', courseId],
  // The learner's activities and progress in one course: ['courses', 'crs_posh', 'learning'].
  courseLearning: (courseId) => ['courses', courseId, 'learning'],
  // One opened activity (lesson text, video points, quiz questions without answers).
  courseActivity: (activityId) => ['course-activity', activityId],
};
