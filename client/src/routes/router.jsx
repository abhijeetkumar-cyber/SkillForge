// router.jsx is the one route table of the app: it says which page shows for each URL.

// createBrowserRouter builds a router that reads the real browser address bar.
import { createBrowserRouter, redirect } from 'react-router';
// RequireAuth lets logged-in users through and sends everyone else to /login.
import RequireAuth from '@/components/auth/RequireAuth';
// PageLoader is the full-page spinner shown while a lazy page loads.
import PageLoader from '@/components/layout/PageLoader';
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
    // The parent route for every page that uses the Navbar and the Footer.
    path: '/',
    // The layout that wraps all child pages below.
    element: <PublicLayout />,
    // If a child page throws an error, show ErrorPage instead.
    errorElement: <ErrorPage />,
    // Shown while a lazy page is still downloading on the first page load.
    hydrateFallbackElement: <PageLoader />,
    // The pages that show inside PublicLayout.
    children: [
      // "index: true" means this child matches the parent URL exactly ("/").
      { index: true, element: <HomePage /> },
      {
        // A layout route with no path: its pages need a login.
        // RequireAuth checks the session, then renders the child page or goes to /login.
        element: <RequireAuth />,
        children: [
          // /resources: the learning resources page, loaded only when opened.
          { path: 'resources', lazy: lazyPage(() => import('@/pages/ResourcesPage')) },
          // /path: the career quest, the learner's course path for their role.
          // /path?track=trk_x shows any role's path in preview.
          { path: 'path', lazy: lazyPage(() => import('@/pages/LearningPathPage')) },
          // /dashboard: the learner's home base in the 3D world: pathway, notices, activity, due dates.
          { path: 'dashboard', lazy: lazyPage(() => import('@/pages/DashboardPage')) },
          // /courses: every course as a checkpoint of the course world.
          { path: 'courses', lazy: lazyPage(() => import('@/pages/CoursesPage')) },
          // /courses/:courseId: one course. Its lessons, videos, quizzes and assignments are
          // checkpoints on a path; the service checks every piece of work before it gives credit.
          { path: 'courses/:courseId', lazy: lazyPage(() => import('@/pages/CourseDetailsPage')) },
          // Old links of the retired snake game go to the course pages that replaced it.
          // The loader redirects before anything renders; Component only tells the router the route is complete.
          { path: 'play', loader: () => redirect('/courses'), Component: RedirectOnly },
          { path: 'courses/:courseId/play', loader: ({ params }) => redirect(`/courses/${params.courseId}`), Component: RedirectOnly },
          // /profile: your own profile page.
          { path: 'profile', lazy: lazyPage(() => import('@/pages/ProfilePage')) },
          // /people: the list of people (admins and managers).
          { path: 'people', lazy: lazyPage(() => import('@/pages/PeoplePage')) },
          // /people/:userId: the profile of another person. ":userId" is a URL
          // parameter, so /people/usr_employee_01 gives userId = "usr_employee_01".
          // It reuses ProfilePage.
          { path: 'people/:userId', lazy: lazyPage(() => import('@/pages/ProfilePage')) },
        ],
      },
      // Add the dev-only routes here (an empty list in production).
      ...devOnlyRoutes,
      // "*" matches any URL that no other route matched: show the 404 page.
      { path: '*', element: <NotFoundPage /> },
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
    ],
  },
]);
