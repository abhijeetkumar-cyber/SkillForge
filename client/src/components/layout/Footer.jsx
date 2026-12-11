// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// The SkillForge logo component.
import Logo from '@/components/layout/Logo';

// The link groups of the footer. Each group has a title and a list of links.
// To add a link, add an object here; the JSX below needs no change.
const FOOTER_SECTIONS = [
  {
    title: 'Learn',
    links: [
      { to: '/dashboard', label: 'Dashboard' },
      { to: '/courses', label: 'Courses' },
      { to: '/path', label: 'My learning path' },
      { to: '/resources', label: 'Learning resources' },
    ],
  },
  {
    title: 'Account',
    links: [
      { to: '/profile', label: 'My profile' },
      { to: '/login', label: 'Log in' },
    ],
  },
];

/**
 * The footer: a dark forest green band with ivory text and soft gold headings, so the
 * public pages end like the landing page.
 */
export default function Footer() {
  // The current year for the copyright line.
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-auto border-t border-gold-500/25 bg-forest-950 text-ivory-50">
      {/* The upper part: one column on phones, the logo plus two link groups from "sm". */}
      <div className="container-page grid gap-10 py-12 sm:grid-cols-4">
        {/* The logo in ivory, and a short text. */}
        <div className="sm:col-span-2">
          <Logo onDark />
          <p className="mt-4 max-w-sm text-sm leading-6 text-ivory-50/75">
            SkillForge is the training world for every role in your company: HR policies, engineering,
            AI, security, leadership and more.
          </p>
        </div>

        {/* One <nav> per link group. */}
        {FOOTER_SECTIONS.map((section) => (
          <nav key={section.title} aria-label={section.title}>
            <h2 className="text-base text-gold-200">{section.title}</h2>
            <ul className="mt-3 space-y-2">
              {section.links.map((link) => (
                <li key={link.label}>
                  {/* Soft ivory text on the dark forest green (more than 10:1 contrast). */}
                  <Link to={link.to} className="rounded text-sm text-ivory-50/85 underline-offset-4 hover:text-ivory-50 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* The bottom bar with the copyright line, under a thin line. */}
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-center text-xs text-ivory-50/60 sm:text-left">© {year} SkillForge. All rights reserved.</p>
      </div>
    </footer>
  );
}
