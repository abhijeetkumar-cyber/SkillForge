// router.jsx is the one route table of the app: it says which page shows for each URL.

// createBrowserRouter builds a router that reads the real browser address bar.
import { createBrowserRouter, redirect } from 'react-router';
// RequireAuth lets logged-in users through and sends everyone else to /login.
import RequireAuth from '@/components/auth/RequireAuth';
// RequireRole lets only some roles through and shows a 403 panel to the others.
import RequireRole from '@/components/auth/RequireRole';
// Sends staff from a learner address to the same thing in the workspace.
import StaffRedirect from '@/components/auth/StaffRedirect';
// PageLoader is the full-page spinner shown while a lazy page loads.
import PageLoader from '@/components/layout/PageLoader';
// AppLayout is the frame of the logged-in pages: the role sidebar and the page.
import AppLayout from '@/layouts/AppLayout';
// StaffLayout is the plain frame of the management workspace (admin, manager, trainer).
import StaffLayout from '@/layouts/StaffLayout';
// AuthLayout is the two-column frame of the login and invite pages.
import AuthLayout from '@/layouts/AuthLayout';
// PublicLayout is the frame with the Navbar and the Footer.
import PublicLayout from '@/layouts/PublicLayout';
// ErrorPage shows when a route throws an error.
import ErrorPage from '@/pages/ErrorPage';
// HomePage is the landing page at "/". It loads at once, because most visitors start there.
import HomePage from '@/pages/HomePage';
// NotFoundPage shows for any URL that no route matches (the 404 page).
import NotFoundPage from '@/pages/NotFoundPage';
// UiKitPage shows all UI kit components. It is used only during development.
import UiKitPage from '@/pages/UiKitPage';
// The role values, for the RequireRole groups.
import { ROLES } from '@/constants/roles';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';

// The roles that see other people (everyone except trainees).
const STAFF_ROLES = [ROLES.MANAGER, ROLES.TRAINER, ROLES.ADMIN];

/*
 * The staff addresses before the management workspace, and where each one goes now.
 * [old path, (params) => new path]. Used by the redirect routes below.
 */
const OLD_STAFF_ADDRESSES = [
  ['trainer', () => wsPath.overview],
  ['trainer/courses', () => wsPath.courses],
  ['trainer/courses/new', () => wsPath.courseNew],
  ['trainer/courses/:courseId', (params) => wsPath.course(params.courseId)],
  ['trainer/courses/:courseId/edit', (params) => `${wsPath.course(params.courseId)}/edit`],
  ['trainer/courses/:courseId/preview', (params) => wsPath.coursePreview(params.courseId)],
  ['trainees', () => wsPath.trainees],
  ['team', () => wsPath.trainees],
  ['people', () => wsPath.trainees],
  ['admin', () => wsPath.overview],
  ['admin/people', () => wsPath.users],
  ['admin/invites', () => wsPath.invitations],
];

/** The empty screen of a route that only redirects (its loader moves on before it shows). */
function RedirectOnly() {
  return null;
}

/**
 * Load a page's code only when someone opens that page (code splitting).
 * Vite puts each dynamic import() in its own file, so the home page does not
 * download the form libraries that only the login and invite pages use.
 * React Router calls the "lazy" function of a route the first time that route
 * matches. The function must return an object such as { Component }.
 */
function lazyPage(importPage) {
  // Return the function that React Router will call later, not the page itself.
  return async () => {
    // Download the page file and take its default export (the page component).
    const { default: Component } = await importPage();
    // React Router renders this Component for the route.
    return { Component };
  };
}

// Pages that exist only while you develop (npm run dev). In a production
// build import.meta.env.DEV is false, so this list is empty and Vite leaves
// UiKitPage out of the bundle.
const devOnlyRoutes = import.meta.env.DEV ? [{ path: 'ui-kit', element: <UiKitPage /> }] : [];

// Export the router so main.jsx can give it to <RouterProvider>.
// Each object in the array is a route. A route can have child routes;
// the parent's element shows the child page in the place of its <Outlet />.
export const router = createBrowserRouter([
  {
    // The parent route of the public pages that use the Navbar and the Footer.
    path: '/',
    // The layout that wraps all child pages below.
    element: <PublicLayout />,
    // If a child page throws an error, show ErrorPage instead.
    errorElement: <ErrorPage />,
    // Shown while a lazy page is still downloading on the first page load.
    hydrateFallbackElement: <PageLoader />,
    // The pages that show inside PublicLayout: the home page, dev pages and the 404 page.
    children: [
      // "index: true" means this child matches the parent URL exactly ("/").
      { index: true, element: <HomePage /> },
      // Add the dev-only routes here (an empty list in production).
      ...devOnlyRoutes,
      // "*" matches any URL that no other route matched: show the 404 page.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    // A layout route with no path: every page below needs a login.
    // RequireAuth checks the session, then renders AppLayout or goes to /login.
    element: <RequireAuth />,
    // If a page throws an error, show ErrorPage instead.
    errorElement: <ErrorPage />,
    // Shown while a lazy page is still downloading on the first page load.
    hydrateFallbackElement: <PageLoader />,
    children: [
      {
        // The management workspace of admins, managers and trainers: one plain layout (no 3D world,
        // no animation); the sidebar links change by role. handle.crumb names each level of the breadcrumbs.
        element: <StaffLayout />,
        children: [
          {
            // Every page below: staff only (the services check the role again).
            element: <RequireRole roles={STAFF_ROLES} />,
            children: [
              {
                path: 'workspace',
                handle: { crumb: 'Workspace' },
                children: [
                  // /workspace: the overview of the role (admin, manager or trainer numbers).
                  { index: true, lazy: lazyPage(() => import('@/pages/workspace/WorkspaceOverviewPage')) },
                  // Trainees: the list, one profile (six tabs) and the path editor of one trainee.
                  {
                    path: 'trainees',
                    handle: { crumb: 'Trainees' },
                    children: [
                      { index: true, lazy: lazyPage(() => import('@/pages/workspace/TraineesPage')) },
                      {
                        path: ':userId',
                        handle: { crumb: 'Profile' },
                        children: [
                          { index: true, lazy: lazyPage(() => import('@/pages/workspace/TraineeProfilePage')) },
                          { path: 'path', handle: { crumb: 'Learning path' }, lazy: lazyPage(() => import('@/pages/workspace/PathEditorPage')) },
                        ],
                      },
                    ],
                  },
                  // Courses: admin and trainer manage them; a manager sees the published catalogue.
                  {
                    path: 'courses',
                    handle: { crumb: 'Courses' },
                    children: [
                      { index: true, lazy: lazyPage(() => import('@/pages/workspace/CoursesPage')) },
                      {
                        // Create, edit and preview: trainers and admins (the course builder service checks too).
                        element: <RequireRole roles={[ROLES.TRAINER, ROLES.ADMIN]} />,
                        children: [
                          { path: 'new', handle: { crumb: 'Create course' }, lazy: lazyPage(() => import('@/pages/workspace/courses/CourseNewPage')) },
                          {
                            path: ':courseId',
                            handle: { crumb: 'Course' },
                            children: [
                              { index: true, lazy: lazyPage(() => import('@/pages/workspace/courses/CoursePage')) },
                              { path: 'edit', handle: { crumb: 'Editor' }, lazy: lazyPage(() => import('@/pages/workspace/courses/CourseEditorPage')) },
                              { path: 'preview', handle: { crumb: 'Preview' }, lazy: lazyPage(() => import('@/pages/workspace/courses/CoursePreviewPage')) },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  // Learning paths of every trainee in scope, and the path templates.
                  { path: 'paths', handle: { crumb: 'Learning paths' }, lazy: lazyPage(() => import('@/pages/workspace/PathsPage')) },
                  // Groups: the list, one group, and the assign wizard.
                  {
                    path: 'groups',
                    handle: { crumb: 'Groups' },
                    children: [
                      { index: true, lazy: lazyPage(() => import('@/pages/workspace/GroupsPage')) },
                      {
                        path: ':groupId',
                        handle: { crumb: 'Group' },
                        children: [
                          { index: true, lazy: lazyPage(() => import('@/pages/workspace/GroupPage')) },
                          { path: 'assign', handle: { crumb: 'Assign courses' }, lazy: lazyPage(() => import('@/pages/workspace/GroupAssignPage')) },
                        ],
                      },
                    ],
                  },
                  // Who got which course, from where (individual or group).
                  { path: 'assignments', handle: { crumb: 'Assignments' }, lazy: lazyPage(() => import('@/pages/workspace/AssignmentsPage')) },
                  // Work to review (handed-in assignments, practical tasks, short answers) and one review.
                  {
                    path: 'reviews',
                    handle: { crumb: 'Reviews' },
                    children: [
                      { index: true, lazy: lazyPage(() => import('@/pages/workspace/ReviewsPage')) },
                      { path: ':submissionId', handle: { crumb: 'Review' }, lazy: lazyPage(() => import('@/pages/workspace/ReviewPage')) },
                    ],
                  },
                  // Resources added to trainee profiles (PDF, video link, external link).
                  { path: 'resources', handle: { crumb: 'Resources' }, lazy: lazyPage(() => import('@/pages/workspace/ResourcesPage')) },
                  // Reports: tables with filters and CSV download.
                  { path: 'reports', handle: { crumb: 'Reports' }, lazy: lazyPage(() => import('@/pages/workspace/ReportsPage')) },
                  // Trainers: admins and managers.
                  {
                    element: <RequireRole roles={[ROLES.ADMIN, ROLES.MANAGER]} />,
                    children: [{ path: 'trainers', handle: { crumb: 'Trainers' }, lazy: lazyPage(() => import('@/pages/workspace/TrainersPage')) }],
                  },
                  // The course builder home of a trainer: drafts and unpublished changes.
                  {
                    element: <RequireRole roles={[ROLES.TRAINER, ROLES.ADMIN]} />,
                    children: [{ path: 'builder', handle: { crumb: 'Course builder' }, lazy: lazyPage(() => import('@/pages/workspace/CourseBuilderPage')) }],
                  },
                  // Invitations: admins and managers (a manager invites trainees and trainers into their own team, D14).
                  {
                    element: <RequireRole roles={[ROLES.ADMIN, ROLES.MANAGER]} />,
                    children: [{ path: 'invitations', handle: { crumb: 'Invitations' }, lazy: lazyPage(() => import('@/pages/workspace/InvitationsPage')) }],
                  },
                  // Admin only: users, managers, departments, settings.
                  {
                    element: <RequireRole roles={[ROLES.ADMIN]} />,
                    children: [
                      { path: 'users', handle: { crumb: 'User management' }, lazy: lazyPage(() => import('@/pages/workspace/UsersPage')) },
                      { path: 'managers', handle: { crumb: 'Managers' }, lazy: lazyPage(() => import('@/pages/workspace/ManagersPage')) },
                      { path: 'departments', handle: { crumb: 'Departments' }, lazy: lazyPage(() => import('@/pages/workspace/DepartmentsPage')) },
                      { path: 'settings', handle: { crumb: 'Settings' }, lazy: lazyPage(() => import('@/pages/workspace/SettingsPage')) },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      // --- The old staff addresses move to the workspace (bookmarks and old links keep working). ---
      // The loader redirects before anything renders; the search part (like ?section=) stays.
      ...OLD_STAFF_ADDRESSES.map(([from, to]) => ({
        path: from,
        loader: ({ params, request }) => redirect(`${to(params)}${new URL(request.url).search}`),
        Component: RedirectOnly,
      })),
      {
        // The frame of the logged-in pages: the sidebar with the role's links.
        element: <AppLayout />,
        children: [
          // --- Pages of every role (each person's own training; staff reach them as "My training"). ---
          // /dashboard: the trainee dashboard: continue learning, the path, what is due and what is done (staff go to the workspace).
          { path: 'dashboard', lazy: lazyPage(() => import('@/pages/DashboardPage')) },
          // /courses: every course as a checkpoint of the course world.
          { path: 'courses', lazy: lazyPage(() => import('@/pages/CoursesPage')) },
          // /courses/:courseId: one course: the header and the outline (modules, lessons, final quiz,
          // final assignment, completed). The service checks every piece of work before it gives credit.
          { path: 'courses/:courseId', lazy: lazyPage(() => import('@/pages/CourseDetailsPage')) },
          // /courses/:courseId/learn/:activityId: one lesson, video, quiz or assignment, in one layout.
          { path: 'courses/:courseId/learn/:activityId', lazy: lazyPage(() => import('@/pages/LearnPage')) },
          // Old links of the retired snake game go to the course pages that replaced it.
          // The loader redirects before anything renders; Component only tells the router the route is complete.
          { path: 'play', loader: () => redirect('/courses'), Component: RedirectOnly },
          { path: 'courses/:courseId/play', loader: ({ params }) => redirect(`/courses/${params.courseId}`), Component: RedirectOnly },
          // /path: the trainee's learning path, a forest trail from the first course (top) to the last (bottom).
          // It replaced the career quest. Staff go to the workspace.
          { path: 'path', lazy: lazyPage(() => import('@/pages/MyPathPage')) },
          // /resources: the learning resources page.
          { path: 'resources', lazy: lazyPage(() => import('@/pages/ResourcesPage')) },
          // /profile: your own profile page.
          { path: 'profile', lazy: lazyPage(() => import('@/pages/ProfilePage')) },
          // /people/:userId: the profile of another person. ":userId" is a URL parameter,
          // so /people/usr_employee_01 gives userId = "usr_employee_01". It reuses ProfilePage;
          // the service answers 404 for a person this viewer may not see.
          // Staff see other people in the workspace profile instead (StaffRedirect sends them there).
          {
            element: <StaffRedirect to={(params) => wsPath.trainee(params.userId)} />,
            children: [{ path: 'people/:userId', lazy: lazyPage(() => import('@/pages/ProfilePage')) }],
          },
        ],
      },
    ],
  },
  {
    // A layout route with no path: it adds AuthLayout around its children
    // without adding anything to the URL.
    element: <AuthLayout />,
    // Show ErrorPage if one of these pages throws.
    errorElement: <ErrorPage />,
    // Show the spinner while a lazy page downloads on the first load.
    hydrateFallbackElement: <PageLoader />,
    children: [
      // /login: the login page.
      { path: 'login', lazy: lazyPage(() => import('@/pages/LoginPage')) },
      // /invite/:token: the page that accepts an invite. ":token" comes from the invite email link.
      { path: 'invite/:token', lazy: lazyPage(() => import('@/pages/AcceptInvitePage')) },
      // /forgot-password: ask for a reset link by email (real API since backend Phase 2).
      { path: 'forgot-password', lazy: lazyPage(() => import('@/pages/ForgotPasswordPage')) },
      // /reset-password/:token: choose a new password. ":token" comes from the reset email link.
      { path: 'reset-password/:token', lazy: lazyPage(() => import('@/pages/ResetPasswordPage')) },
    ],
  },
]);
