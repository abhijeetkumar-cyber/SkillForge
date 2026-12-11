// useEffect runs code after render; useRef keeps the menu button and the first drawer link;
// useState keeps whether the phone drawer is open.
import { useEffect, useRef, useState } from 'react';
// NavLink knows if its page is the open one; useLocation closes the drawer on a page change;
// useNavigate moves to the home page after log out.
import { NavLink, useLocation, useNavigate } from 'react-router';
// AnimatePresence lets the drawer animate out; motion animates its slide and the backdrop fade.
import { AnimatePresence, motion } from 'motion/react';
// toast shows the "logged out" message.
import toast from 'react-hot-toast';
// One icon per link, plus the menu, close and log out icons.
import {
  BookOpen,
  Gauge,
  LayoutDashboard,
  Library,
  LogOut,
  Map,
  Menu,
  UserRound,
  X,
} from 'lucide-react';
// The SkillForge logo.
import Logo from '@/components/layout/Logo';
// The avatar of the UI kit.
import { Avatar } from '@/components/ui';
// The roles and their labels, and the home page of each role.
import { ROLES, ROLE_LABELS } from '@/constants/roles';
import { homePathOf } from '@/constants/portal';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The links of each group. roles: only these roles see the link (the routes and services
// check the role again). end: active only on that exact address.
const LINK_GROUPS = [
  {
    // The work pages of each role. A trainee has none, so the group does not show for them.
    title: 'Portal',
    links: [
      // The work of every staff role is in the management workspace; this link leads back to it.
      { to: '/workspace', label: 'Back to workspace', icon: Gauge, roles: [ROLES.ADMIN, ROLES.MANAGER, ROLES.TRAINER], end: true },
    ],
  },
  {
    // Everyone takes training, so every role sees these.
    title: 'My training',
    links: [
      // The dashboard and the learning path are for trainees (staff have the workspace overview instead).
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: [ROLES.EMPLOYEE] },
      { to: '/courses', label: 'Courses', icon: BookOpen },
      { to: '/path', label: 'My learning path', icon: Map, roles: [ROLES.EMPLOYEE] },
      { to: '/resources', label: 'Resources', icon: Library },
      { to: '/profile', label: 'My profile', icon: UserRound },
    ],
  },
];

/** One link. The open page gets emerald with a gold line on its left edge; only colours change (a menu has no motion). */
// ref: React 19 passes it as a normal prop; it goes on to the link, so the drawer can focus it.
function SidebarLink({ link, onClick, ref }) {
  // The icon component of the link.
  const Icon = link.icon;
  return (
    <NavLink
      ref={ref}
      to={link.to}
      end={link.end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
          // The open page: emerald with a gold line on the left edge. Others: soft ivory, a faint light on hover.
          isActive ? 'bg-forest-700 text-white shadow-[inset_3px_0_0_0_var(--color-gold-500)]' : 'text-ivory-50/80 hover:bg-white/[0.07] hover:text-ivory-50',
        )
      }
    >
      {({ isActive }) => (
        <>
          {/* The icon: soft gold on the open page, a quiet sage on the others. */}
          <Icon className={cn('size-4 shrink-0', isActive ? 'text-gold-200' : 'text-forest-100/60 group-hover:text-forest-100')} aria-hidden="true" />
          {link.label}
        </>
      )}
    </NavLink>
  );
}

/** The links, grouped, and the account area. The desktop column and the phone drawer both use it. */
function SidebarContent({ user, onNavigate, onLogOut, firstLinkRef }) {
  // The groups with only the links this role may see. Groups with no links are left out.
  const groups = LINK_GROUPS.map((group) => ({
    ...group,
    links: group.links.filter((link) => !link.roles || link.roles.includes(user.role)),
  })).filter((group) => group.links.length > 0);
  return (
    <div className="flex h-full flex-col gap-4">
      {/* The logo goes to the role's home page. */}
      <Logo to={homePathOf(user)} onClick={onNavigate} onDark className="self-start px-1 pt-1" />
      {/* The link groups. overflow-y-auto: on short screens the links scroll, the account stays. */}
      <nav aria-label="App" className="-mx-1 flex-1 overflow-y-auto px-1">
        {groups.map((group, groupIndex) => (
          <section key={group.title} aria-labelledby={`sidebar-group-${groupIndex}`} className="mt-3 first:mt-0">
            <h2 id={`sidebar-group-${groupIndex}`} className="px-3 pb-2 font-sans text-[0.6875rem] font-semibold tracking-[0.2em] text-gold-200/70 uppercase">
              {group.title}
            </h2>
            <ul className="flex flex-col gap-1">
              {group.links.map((link, linkIndex) => (
                <li key={link.to}>
                  {/* The first link of the drawer gets the focus when the drawer opens. */}
                  <SidebarLink link={link} onClick={onNavigate} ref={groupIndex === 0 && linkIndex === 0 ? firstLinkRef : undefined} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
      {/* The account: the avatar, name and role, and the log out button. */}
      <div className="border-t border-white/10 pt-4">
        <div className="flex items-center gap-2.5 px-1">
          <Avatar src={user.avatarUrl} name={user.name} size="sm" decorative className="ring-1 ring-gold-500/40" />
          <p className="min-w-0 text-sm leading-tight">
            <span className="block truncate font-medium text-ivory-50">{user.name}</span>
            <span className="block text-xs text-forest-100/70">{ROLE_LABELS[user.role]}</span>
          </p>
        </div>
        {/* Log out: a quiet hairline button on the deep green. */}
        <button
          type="button"
          onClick={onLogOut}
          className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border border-white/15 text-sm font-medium text-ivory-50/85 transition-colors duration-150 hover:border-gold-500/50 hover:text-ivory-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
        >
          <LogOut className="size-4" aria-hidden="true" /> Log out
        </button>
      </div>
    </div>
  );
}

/**
 * The navigation of the logged-in app: a deep forest green column on the left from 1024px, and on smaller
 * screens a top bar with a menu button that opens the same links in a drawer.
 * inertTargetId: the id of the main area, made inert while the drawer is open, so Tab stays in the drawer.
 */
export default function AppSidebar({ inertTargetId }) {
  // The logged-in user and the log out function.
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Is the phone drawer open?
  const [isOpen, setIsOpen] = useState(false);
  // The menu button (focus goes back to it on close) and the first link (focus goes there on open).
  const menuButtonRef = useRef(null);
  const firstLinkRef = useRef(null);

  // A new page closes the drawer. Comparing with the previous address while rendering is the
  // React way to reset state when a value changes.
  const [lastPath, setLastPath] = useState(location.pathname);
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname);
    setIsOpen(false);
  }

  // While the drawer is open: Escape closes it, the page behind is inert, and the focus moves in.
  useEffect(() => {
    if (!isOpen) return undefined;
    // The main area and the top bar: inert means no focus and no clicks.
    const main = document.getElementById(inertTargetId);
    main?.setAttribute('inert', '');
    // Put the focus on the first link of the drawer.
    firstLinkRef.current?.focus();
    // Escape closes the drawer.
    function handleKeyDown(event) {
      if (event.key === 'Escape') setIsOpen(false);
    }
    document.addEventListener('keydown', handleKeyDown);
    // The menu button to give the focus back to (read now, so the cleanup uses the same element).
    const menuButton = menuButtonRef.current;
    return () => {
      // Clean up: the page works again, and the focus returns to the menu button.
      main?.removeAttribute('inert');
      document.removeEventListener('keydown', handleKeyDown);
      menuButton?.focus();
    };
  }, [isOpen, inertTargetId]);

  // Log out, say so, and go to the public home page. replace: Back does not open a protected page.
  function handleLogOut() {
    setIsOpen(false);
    signOut();
    toast.success('You are logged out.');
    navigate('/', { replace: true });
  }

  // RequireAuth runs before this layout, so the user exists. The check keeps a log out render safe.
  if (!user) return null;

  return (
    <>
      {/* Desktop: a sticky deep forest green column the height of the screen, with a thin gold edge on the right. */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 border-r border-gold-500/20 bg-forest-900 p-4 lg:block">
        <SidebarContent user={user} onLogOut={handleLogOut} />
      </aside>

      {/* Phones and tablets: a top bar with the menu button, the logo and the avatar.
          inert while the drawer is open, so Tab cannot leave the drawer. */}
      <header className="sticky top-0 z-40 px-3 pt-3 lg:hidden" inert={isOpen}>
        <div className="flex h-16 items-center gap-3 rounded-2xl border border-gold-500/20 bg-forest-900 px-3 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.7)]">
          <button
            ref={menuButtonRef}
            type="button"
            className="grid size-11 shrink-0 place-items-center rounded-full text-ivory-50 transition-colors duration-150 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
            aria-expanded={isOpen}
            aria-controls="app-drawer"
            aria-label="Open menu"
            onClick={() => setIsOpen(true)}
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <Logo to={homePathOf(user)} onDark />
          {/* The avatar links to the profile; ml-auto pushes it to the right edge. */}
          <NavLink to="/profile" aria-label={`My profile: ${user.name}`} className="ml-auto rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
            <Avatar src={user.avatarUrl} name={user.name} size="sm" decorative />
          </NavLink>
        </div>
      </header>

      {/* The drawer and its backdrop. AnimatePresence plays the exit before they leave the page. */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" key="drawer">
            {/* The backdrop: a click closes the drawer. It only fades (opacity). */}
            <motion.div
              className="absolute inset-0 bg-forest-950/55"
              aria-hidden="true"
              onClick={() => setIsOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
            />
            {/* The drawer: slides in from the left edge (transform only). role dialog with
                aria-modal tells screen readers that the page behind is not in use. */}
            <motion.div
              id="app-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute inset-y-3 left-3 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-gold-500/20 bg-forest-900 p-4 shadow-[0_30px_60px_-30px_rgb(0_0_0/0.8)]"
              initial={{ x: '-110%' }}
              animate={{ x: 0 }}
              exit={{ x: '-110%', transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
              transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }}
            >
              {/* The close button, in the top right corner of the drawer. */}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close menu"
                className="absolute top-3 right-3 grid size-11 place-items-center rounded-full text-ivory-50/80 transition-colors duration-150 hover:bg-white/[0.08] hover:text-ivory-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
              <SidebarContent user={user} onNavigate={() => setIsOpen(false)} onLogOut={handleLogOut} firstLinkRef={firstLinkRef} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
