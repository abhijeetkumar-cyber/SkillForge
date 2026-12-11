// Outlet is the place where the child page shows. useLocation gives the address, to key the page change.
// ScrollRestoration scrolls to the top on a new page, and back to the old spot on "Back".
import { Outlet, ScrollRestoration, useLocation } from 'react-router';
// motion fades and lifts each new page in while the forest camera glides to its place.
import { MotionConfig, motion } from 'motion/react';
// Navbar is the top navigation bar of the site.
import Navbar from '@/components/layout/Navbar';
// Footer is the dark forest green bottom of every page.
import Footer from '@/components/layout/Footer';
// The landing page ("/") has its own quiet navbar and footer (deep green, serif wordmark).
import LandingNav from '@/components/landing/LandingNav';
import LandingFooter from '@/components/landing/LandingFooter';

/**
 * The frame of every page that has the Navbar and the Footer. The 3D world (WorldBackdrop in
 * main.jsx) stays behind it the whole time; this layout is clear, so the world shows through.
 * Each new page fades in and rises 10px, a little after the camera starts to fly, so the panels
 * seem to arrive at the new place. Only the entrance animates: the old page leaves at once,
 * so a click never waits for an exit animation.
 */
export default function PublicLayout() {
  const location = useLocation();
  // true on the landing page: it gets the landing navbar and footer instead of the plain ones.
  const landing = location.pathname === '/';
  return (
    // reducedMotion "user": with "less motion" on, pages only fade.
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col">
        {/* "Skip to main content" link for keyboard users. It shows only when it gets focus. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ivory-50 focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
        >
          Skip to main content
        </a>
        {landing ? <LandingNav /> : <Navbar />}
        {/* tabIndex={-1} lets the skip link move focus here, but Tab does not stop on it. */}
        <main id="main-content" className="flex-1" tabIndex={-1}>
          {/* key: a new address remounts the wrapper, so the entrance plays for each page. */}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: [0.23, 1, 0.32, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
        {landing ? <LandingFooter /> : <Footer />}
        <ScrollRestoration />
      </div>
    </MotionConfig>
  );
}
