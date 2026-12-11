// Link opens a page of the app without a full reload.
import { Link } from 'react-router';
// The home page of each role.
import { homePathOf } from '@/constants/portal';
// The login session: user is null when nobody is logged in.
import { useAuth } from '@/hooks/useAuth';

/**
 * The footer of the landing page only: the wordmark and one line about SkillForge, the real
 * entry points of the app, and the copyright. Deep green, hairline edges, no decoration.
 * Every link opens a real page: the login page for visitors, the role's pages after login.
 */
export default function LandingFooter() {
  // The logged-in user, or null.
  const { user } = useAuth();
  // The current year for the copyright line.
  const year = new Date().getFullYear();
  // The links. A visitor gets the login page; a logged-in person gets their own home page.
  const links = user
    ? [
        { to: homePathOf(user), label: 'My home page' },
        { to: '/courses', label: 'Courses' },
        { to: '/resources', label: 'Resources' },
        { to: '/profile', label: 'My profile' },
      ]
    : [{ to: '/login', label: 'Log in' }];

  return (
    <footer className="lux border-t border-ivory/[0.08] bg-pine-950 px-5 sm:px-8">
      {/* The same 1280px column as the rest of the landing page. */}
      <div className="mx-auto grid max-w-7xl gap-10 py-14 md:grid-cols-[1.4fr_1fr]">
        <div>
          {/* The wordmark, the same as in the navbar. */}
          <p className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-2 rotate-45 bg-champagne" />
            <span className="font-serif text-[1.35rem] font-[420] tracking-[-0.02em]">SkillForge</span>
          </p>
          <p className="mt-4 max-w-sm text-sm leading-6 text-sage">
            Training for every role in your company. Accounts are by invitation from your administrator.
          </p>
        </div>
        {/* The entry points of the app. */}
        <nav aria-label="Footer">
          <p className="lux-eyebrow">Enter</p>
          <ul className="mt-4 flex flex-col gap-3">
            {links.map((link) => (
              <li key={link.to}>
                <Link to={link.to} className="lux-link text-ivory/80">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="mx-auto max-w-7xl border-t border-ivory/[0.06] py-6 text-xs text-sage/80">© {year} SkillForge. All rights reserved.</p>
    </footer>
  );
}
