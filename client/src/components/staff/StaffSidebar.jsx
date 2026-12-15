// NavLink marks the open page.
import { NavLink } from 'react-router';
// One icon per link.
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Gauge,
  Hammer,
  Mail,
  Route,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  UsersRound,
} from 'lucide-react';
// The role values.
import { ROLES } from '@/constants/roles';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names.
import { cn } from '@/lib/cn';

/*
 * The links of each staff role, in the order of the sidebar. One layout for every role; only the
 * links change. end: true marks the link active only on that exact address (Overview).
 */
export const WORKSPACE_NAV = Object.freeze({
  [ROLES.ADMIN]: [
    { to: wsPath.overview, label: 'Overview', icon: Gauge, end: true },
    { to: wsPath.users, label: 'User management', icon: UserCog },
    { to: wsPath.trainees, label: 'Trainees', icon: Users },
    { to: wsPath.trainers, label: 'Trainers', icon: ShieldCheck },
    { to: wsPath.managers, label: 'Managers', icon: UsersRound },
    { to: wsPath.courses, label: 'Courses', icon: BookOpen },
    { to: wsPath.paths, label: 'Learning paths', icon: Route },
    { to: wsPath.groups, label: 'Groups', icon: UsersRound },
    { to: wsPath.reviews, label: 'Reviews', icon: ClipboardCheck },
    { to: wsPath.departments, label: 'Departments', icon: Building2 },
    { to: wsPath.invitations, label: 'Invitations', icon: Mail },
    { to: wsPath.reports, label: 'Reports', icon: BarChart3 },
    { to: wsPath.settings, label: 'Settings', icon: Settings },
  ],
  [ROLES.MANAGER]: [
    { to: wsPath.overview, label: 'Overview', icon: Gauge, end: true },
    { to: wsPath.trainees, label: 'My trainees', icon: Users },
    { to: wsPath.trainers, label: 'Trainers', icon: ShieldCheck },
    { to: wsPath.courses, label: 'Courses', icon: BookOpen },
    { to: wsPath.paths, label: 'Learning paths', icon: Route },
    { to: wsPath.groups, label: 'Groups', icon: UsersRound },
    { to: wsPath.assignments, label: 'Assignments', icon: ClipboardList },
    { to: wsPath.reviews, label: 'Reviews', icon: ClipboardCheck },
    { to: wsPath.resources, label: 'Resources', icon: FileText },
    { to: wsPath.invitations, label: 'Invitations', icon: Mail },
    { to: wsPath.reports, label: 'Reports', icon: BarChart3 },
  ],
  [ROLES.TRAINER]: [
    { to: wsPath.overview, label: 'Overview', icon: Gauge, end: true },
    { to: wsPath.trainees, label: 'My trainees', icon: Users },
    { to: wsPath.groups, label: 'My groups', icon: UsersRound },
    { to: wsPath.courses, label: 'My courses', icon: BookOpen },
    { to: wsPath.builder, label: 'Course builder', icon: Hammer },
    { to: wsPath.paths, label: 'Learning paths', icon: Route },
    { to: wsPath.assignments, label: 'Assignments', icon: ClipboardList },
    { to: wsPath.reviews, label: 'Reviews', icon: ClipboardCheck },
    { to: wsPath.resources, label: 'Resources', icon: FileText },
    { to: wsPath.reports, label: 'Reports', icon: BarChart3 },
  ],
});

/**
 * The links of the workspace for one role, for the deep forest green sidebar (and the forest green
 * phone menu). onNavigate closes the phone menu.
 */
export default function StaffSidebar({ role, onNavigate }) {
  // No links for a role without a workspace (trainees never get here: RequireRole stops them).
  const links = WORKSPACE_NAV[role] ?? [];
  return (
    <nav aria-label="Workspace">
      <ul className="flex flex-col gap-0.5">
        {links.map((link) => {
          const Icon = link.icon;
          return (
            <li key={link.to}>
              <NavLink
                to={link.to}
                end={link.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-10 items-center gap-2.5 rounded-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-gold-500',
                    // The open page: an emerald background, white text and a thin gold bar on the left.
                    // The other links: ivory text; on hover a faint light background (a colour change, no motion).
                    isActive ? 'bg-forest-700 text-white shadow-[inset_3px_0_0_0_var(--color-gold-500)]' : 'text-ivory-50/80 hover:bg-white/[0.07] hover:text-ivory-50',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {/* The icon of the open page is gold; the others are a quiet sage. */}
                    <Icon className={cn('size-4 shrink-0', isActive ? 'text-gold-200' : 'text-forest-100/60')} aria-hidden="true" />
                    {link.label}
                  </>
                )}
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
