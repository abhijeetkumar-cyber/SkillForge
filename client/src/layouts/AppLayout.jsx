// Outlet is the place where the child page shows. useLocation gives the address, to key the page change.
// ScrollRestoration scrolls to the top on a new page, and back to the old spot on "Back".
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
// motion fades and lifts each new page in while the forest camera glides to its place.
import { MotionConfig, motion } from 'motion/react';
// The sidebar (desktop) and the top bar with its drawer (phones).
import AppSidebar from '@/components/layout/AppSidebar';
// The role values: only trainees get the page entrance.
import { ROLES } from '@/constants/roles';
// The login session.
import { useAuth } from '@/hooks/useAuth';

// The id of the main area: the skip link goes there, and the drawer makes it inert while open.
const MAIN_ID = 'main-content';

/**
 * The frame of every learner page: the deep forest green sidebar with the links of the person's role,
 * and the page on the right. The 3D forest (WorldBackdrop in main.jsx) stays behind it, so the layout
 * paints no background. For a trainee, each new page fades in and rises 14px while the forest camera
 * glides to the new place. Staff who open their own training ("My training") get no entrance: staff
 * pages have no motion.
 */
export default function AppLayout() {
  // The address, so each page change plays the entrance once.
  const location = useLocation();
  const { user } = useAuth();
  const isTrainee = user?.role === ROLES.EMPLOYEE;
  return (
    // reducedMotion "user": with "less motion" on, Motion skips the movement and keeps the fade.
    <MotionConfig reducedMotion="user">
      {/* A column on phones (top bar, then the page); a row from 1024px (sidebar, then the page). */}
      <div className="min-h-dvh lg:flex">
        {/* "Skip to main content" link for keyboard users. It shows only when it gets focus. */}
        <a
          href={`#${MAIN_ID}`}
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ivory-50 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-forest-900 focus:outline-2 focus:outline-gold-500"
        >
          Skip to main content
        </a>
        <AppSidebar inertTargetId={MAIN_ID} />
        {/* min-w-0 lets the page shrink next to the sidebar; pb-16 leaves room under the last panel.
            tabIndex={-1} lets the skip link move focus here, but Tab does not stop on it. */}
        <main id={MAIN_ID} className="min-w-0 flex-1 pb-16" tabIndex={-1}>
          {/* key: a new address remounts the wrapper, so the entrance plays for each page.
              initial false (staff): the page shows at once. */}
          <motion.div
            key={location.pathname}
            initial={isTrainee ? { opacity: 0, y: 14 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.23, 1, 0.32, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
        <ScrollRestoration />
      </div>
    </MotionConfig>
  );
}
