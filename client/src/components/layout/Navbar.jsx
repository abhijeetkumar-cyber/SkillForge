// useState keeps data between renders. useEffect runs code after rendering.
import { useEffect, useState } from 'react';
// Link: a router link. NavLink: a Link that knows if its page is the current one.
// useNavigate moves to another page in code. useLocation closes the phone menu on a page change.
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
// motion animates the active pill and the phone menu. AnimatePresence lets the menu animate out.
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
// toast shows a small pop-up message.
import toast from 'react-hot-toast';
// Icons: log out, menu, close, and one icon per link.
import { BookOpen, LayoutDashboard, Library, LogOut, Map, Menu, Users, X } from 'lucide-react';
// The SkillForge logo.
import Logo from '@/components/layout/Logo';
// UI kit parts: the avatar and the button.
import { Avatar, Button } from '@/components/ui';
// ROLES: the user roles. ROLE_LABELS: the readable name of each role.
import { ROLES, ROLE_LABELS } from '@/constants/roles';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// All possible links in the navigation bar.
// requiresLogin: only logged-in people see the link.
// roles: only these roles see the link. The API also refuses the others.
// end: active only on that exact address (not on pages under it).
const NAV_LINKS = [
  // The learner's home base in the world.
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, requiresLogin: true },
  // The course world: every course as a checkpoint. Course pages under it keep it active.
  { to: '/courses', label: 'Courses', icon: BookOpen, requiresLogin: true },
  // The career quest: the course path of the learner's role.
  { to: '/path', label: 'My path', icon: Map, requiresLogin: true },
  // The learning resources library.
  { to: '/resources', label: 'Resources', icon: Library, requiresLogin: true },
  // The management workspace of every staff role (admin, manager, trainer).
  { to: '/workspace', label: 'Workspace', icon: Users, roles: [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER] },
];

/** One navigation link. The active one gets the soft sage pill, which slides from link to link. */
function NavItem({ link, pillId, onClick, className }) {
  const Icon = link.icon;
  return (
    <NavLink
      to={link.to}
      end={link.end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'focus-ring relative isolate flex items-center gap-2 rounded-xl px-3 py-2 font-display text-[0.9375rem] font-semibold transition-colors duration-150',
          isActive ? 'text-forest-900' : 'text-slate-600 hover:bg-forest-900/5 hover:text-forest-900',
          className,
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* The active pill. layoutId: Motion moves the one pill from the old link to the new one.
              isolate on the link keeps the pill (-z-10) above the toolbar, under the text. */}
          {isActive && (
            <motion.span
              layoutId={pillId}
              className="absolute inset-0 -z-10 rounded-xl bg-forest-100 shadow-[inset_0_-2px_0_0_var(--color-gold-500)]"
              transition={{ type: 'spring', duration: 0.45, bounce: 0.2 }}
              aria-hidden="true"
            />
          )}
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {link.label}
        </>
      )}
    </NavLink>
  );
}

/**
 * The site navigation: a floating ivory toolbar over the 3D forest, with a soft sage pill on the
 * open page. On phones a menu card drops down. Every link is a real link (keyboard and
 * screen readers work as before); only the look and the motion changed.
 */
export default function Navbar() {
  // Is the phone menu open?
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // The logged-in user (null when nobody is logged in) and the log out function.
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const closeMenu = () => setIsMenuOpen(false);

  // Keep only the links this person may see.
  const links = NAV_LINKS.filter((link) => {
    if (link.roles) return Boolean(user) && link.roles.includes(user.role);
    return !link.requiresLogin || Boolean(user);
  });

  // Log out, say so, and go home. replace: Back does not return to a protected page.
  function handleLogOut() {
    closeMenu();
    signOut();
    toast.success('You are logged out.');
    navigate('/', { replace: true });
  }

  // Close the phone menu with the Escape key.
  useEffect(() => {
    if (!isMenuOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsMenuOpen(false);
    }
    document.addEventListener('keydown', handleKeyDown);
    // Remove the listener when the menu closes.
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen]);

  // A new page (for example Back) closes the phone menu. Changing state while rendering
  // with a "previous value" check is the React way to reset state on a prop change.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setIsMenuOpen(false);
  }

  return (
    // reducedMotion "user": with "less motion" on, Motion skips the movement.
    <MotionConfig reducedMotion="user">
      {/* The header stays at the top. pt-3: the toolbar floats a little below the screen edge. */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
        {/* The toolbar: an ivory bar with a faint edge and a soft shadow. */}
        <nav className="container-page toon-panel flex h-16 items-center justify-between gap-3 rounded-[1.25rem] !px-3 sm:!px-4" aria-label="Main">
          <Logo onClick={closeMenu} />

          {/* Desktop links (from the lg size: there are up to six). */}
          <ul className="hidden items-center gap-1 lg:flex">
            {links.map((link) => (
              <li key={link.label}>
                <NavItem link={link} pillId="nav-pill" />
              </li>
            ))}
          </ul>

          {/* The account area on desktop. */}
          <div className="hidden items-center gap-2 lg:flex">
            {user ? (
              <>
                {/* The profile link with the avatar, name and role. */}
                <NavLink
                  to="/profile"
                  aria-label={`My profile: ${user.name}`}
                  className={({ isActive }) =>
                    cn('focus-ring flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-forest-900/5', isActive && 'bg-forest-100')
                  }
                >
                  <Avatar name={user.name} size="sm" decorative />
                  {/* The name and role, on wide screens only. */}
                  <span className="hidden text-sm leading-tight xl:block">
                    <span className="block font-display font-semibold text-ink">{user.name}</span>
                    <span className="block text-xs text-slate-500">{ROLE_LABELS[user.role]}</span>
                  </span>
                </NavLink>
                <Button size="sm" variant="outline" leftIcon={LogOut} onClick={handleLogOut}>
                  Log out
                </Button>
              </>
            ) : (
              // data-cursor-*: on the landing page the torch cursor shows its "go" sign here.
              <Link to="/login" data-cursor-cta="" data-cursor-label="Enter SkillForge" className="btn btn-primary">
                Log in
              </Link>
            )}
          </div>

          {/* The phone menu button. aria-expanded tells screen readers if the menu is open. */}
          <button
            type="button"
            className="btn btn-outline size-11 !p-0 lg:hidden"
            aria-expanded={isMenuOpen}
            aria-controls="mobile-menu"
            aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            {isMenuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </nav>

        {/* The phone menu: a card that drops from the toolbar (from 96% scale, never from 0). */}
        <AnimatePresence>
          {isMenuOpen && (
            <motion.div
              id="mobile-menu"
              key="mobile-menu"
              className="toon-panel absolute inset-x-3 top-[5.25rem] origin-top p-3 sm:inset-x-4 lg:hidden"
              initial={{ opacity: 0, y: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98, transition: { duration: 0.15 } }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            >
              {/* The same links as on desktop, stacked. */}
              <div className="flex flex-col gap-1">
                {links.map((link) => (
                  <NavItem key={link.label} link={link} pillId="nav-pill-mobile" onClick={closeMenu} className="py-3" />
                ))}
              </div>
              {/* The account area, under a thin line. */}
              <div className="mt-3 grid gap-3 border-t border-line pt-3">
                {user ? (
                  <>
                    <NavLink
                      to="/profile"
                      onClick={closeMenu}
                      className={({ isActive }) => cn('focus-ring flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-forest-900/5', isActive && 'bg-forest-100')}
                    >
                      <Avatar name={user.name} size="sm" decorative />
                      <span className="text-sm leading-tight">
                        <span className="block font-display font-semibold text-ink">{user.name}</span>
                        <span className="block text-xs text-slate-500">My profile · {ROLE_LABELS[user.role]}</span>
                      </span>
                    </NavLink>
                    <Button variant="outline" leftIcon={LogOut} onClick={handleLogOut}>
                      Log out
                    </Button>
                  </>
                ) : (
                  <Link to="/login" className="btn btn-primary" onClick={closeMenu}>
                    Log in
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>
    </MotionConfig>
  );
}
