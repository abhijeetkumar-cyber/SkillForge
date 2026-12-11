// useState keeps whether the phone menu is open.
import { useState } from 'react';
// Outlet shows the page; Link goes home; useNavigate moves after log out; ScrollRestoration scrolls to the top on a new page.
import { Link, Outlet, ScrollRestoration, useNavigate } from 'react-router';
// The icons.
import { BookOpen, GraduationCap, LogOut, Menu, X } from 'lucide-react';
// The links of the workspace.
import StaffSidebar from '@/components/staff/StaffSidebar';
// The plain button and toast.
import { Breadcrumbs, StaffButton, staffButtonClasses, staffToast } from '@/components/staff';
// The role names and the home page of each role.
import { ROLE_LABELS } from '@/constants/roles';
import { homePathOf } from '@/constants/portal';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// Switch the 3D world off (a plain ivory page behind the workspace).
import useWorldStation from '@/hooks/useWorldStation';
// cn joins class names.
import { cn } from '@/lib/cn';

// The id of the main area, for the skip link.
const MAIN_ID = 'main-content';

/** The product mark and name. onDark: the ivory version for the forest green sidebar. */
function Brand({ user, onDark = false }) {
  return (
    <Link
      to={homePathOf(user)}
      className={cn(
        'flex items-center gap-2.5 rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2',
        onDark ? 'text-ivory-50 focus-visible:outline-gold-500' : 'text-zinc-900 focus-visible:outline-emerald-700',
      )}
    >
      {/* The mark: a gold cap on deep green, the same family as the landing page. */}
      <span className={cn('grid size-8 place-items-center rounded-md', onDark ? 'bg-forest-700 text-gold-200 ring-1 ring-gold-500/40' : 'bg-forest-900 text-gold-200')}>
        <GraduationCap className="size-4" aria-hidden="true" />
      </span>
      <span className="leading-tight">
        SkillForge
        <span className={cn('block text-xs font-normal', onDark ? 'text-forest-100/70' : 'text-zinc-500')}>{ROLE_LABELS[user.role]} workspace</span>
      </span>
    </Link>
  );
}

/**
 * The frame of the staff workspace (Admin, Trainer, Manager): a calm, professional layout with
 * no 3D world and no animation. From 1024px a deep forest green sidebar runs the full height on
 * the left, with the product name and the links; a white top bar over the page has the person's
 * name, role, "My training" and "Log out". Below 1024px the top bar has the product name and a
 * menu button that opens the same links in a forest green panel under it.
 */
export default function StaffLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  // Is the phone menu open?
  const [menuOpen, setMenuOpen] = useState(false);
  // No world behind staff pages.
  useWorldStation('office');

  /** Log out, then go to the login page. */
  function handleLogOut() {
    signOut();
    staffToast.success('You are logged out.');
    navigate('/login', { replace: true });
  }

  return (
    <div className="staff-ui min-h-dvh lg:flex">
      <a href={`#${MAIN_ID}`} className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:border focus:border-zinc-300 focus:bg-white focus:px-3 focus:py-2 focus:text-sm">
        Skip to main content
      </a>
      {/* The sidebar from 1024px: deep forest green, full height, sticky; a long list scrolls inside. */}
      <aside className="hidden w-64 shrink-0 flex-col bg-forest-900 text-ivory-50 lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-5">
          <Brand user={user} onDark />
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <StaffSidebar role={user.role} />
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {/* The top bar: the product name and menu button below 1024px, and the account. */}
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                className="sbtn sbtn-ghost size-9 p-0 lg:hidden"
                aria-expanded={menuOpen}
                aria-controls="staff-menu"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => setMenuOpen((open) => !open)}
              >
                {menuOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
              </button>
              {/* The product name is in the sidebar from 1024px. */}
              <div className="lg:hidden">
                <Brand user={user} />
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-3">
              <p className="hidden text-right text-sm leading-tight sm:block">
                <span className="block font-medium text-zinc-900">{user.name}</span>
                <span className="block text-xs text-zinc-500">{ROLE_LABELS[user.role]}</span>
              </p>
              {/* Staff take company training too (mandatory courses): this opens their own courses (the dashboard and path are for trainees). */}
              <Link to="/courses" className={staffButtonClasses({ variant: 'ghost', size: 'sm' })}>
                <BookOpen className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">My training</span>
                <span className="sr-only sm:hidden">My training</span>
              </Link>
              <StaffButton variant="secondary" size="sm" leftIcon={LogOut} onClick={handleLogOut}>
                {/* Only the icon on a phone; screen readers still hear "Log out". */}
                <span className="sr-only sm:not-sr-only">Log out</span>
              </StaffButton>
            </div>
          </div>
          {/* The phone menu: the same links, in a forest green panel under the top bar. */}
          {menuOpen && (
            <div id="staff-menu" className="bg-forest-900 px-3 py-3 lg:hidden">
              <StaffSidebar role={user.role} onNavigate={() => setMenuOpen(false)} />
            </div>
          )}
        </header>
        {/* tabIndex -1: the skip link can move focus here. */}
        <main id={MAIN_ID} tabIndex={-1} className="min-w-0 px-4 py-6 sm:px-6 lg:px-8">
          {/* Where the page is in the workspace (from the routes' handle.crumb). */}
          <Breadcrumbs />
          <Outlet />
        </main>
      </div>
      <ScrollRestoration />
    </div>
  );
}
