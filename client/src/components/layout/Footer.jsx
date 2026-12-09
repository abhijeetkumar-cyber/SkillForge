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
      { to: '/path', label: 'Career quest' },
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
 * The footer: a grassy ground strip at the bottom of the world. A row of SVG grass tufts
 * sits on its top edge, so the page "lands" on the ground.
 */
export default function Footer() {
  // The current year for the copyright line.
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-auto border-t-[3px] border-ink bg-grass-500 text-ink">
      {/* The grass tufts on the top edge. Decoration only. */}
      <svg className="absolute inset-x-0 -top-[13px] h-3.5 w-full text-grass-500" viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 10 L3 3 L6 10 L9 4 L12 10 L15 2 L18 10 L21 5 L24 10 L27 3 L30 10 L33 4 L36 10 L39 2 L42 10 L45 5 L48 10 L51 3 L54 10 L57 4 L60 10 L63 2 L66 10 L69 5 L72 10 L75 3 L78 10 L81 4 L84 10 L87 2 L90 10 L93 5 L96 10 L99 3 L102 10 L105 4 L108 10 L111 2 L114 10 L117 5 L120 10 Z"
          fill="currentColor"
        />
      </svg>
      {/* The upper part: one column on phones, the logo plus two link groups from "sm". */}
      <div className="container-page grid gap-10 py-12 sm:grid-cols-4">
        {/* The logo on a paper sticker, and a short text. */}
        <div className="sm:col-span-2">
          <div className="inline-block rounded-2xl border-2 border-ink bg-paper px-3 py-2 shadow-[0_3px_0_0_var(--color-ink)]">
            <Logo />
          </div>
          <p className="mt-4 max-w-sm text-sm leading-6 font-medium text-ink">
            SkillForge is the training world for every role in your company: HR policies, engineering,
            AI, security, leadership and more.
          </p>
        </div>

        {/* One <nav> per link group. */}
        {FOOTER_SECTIONS.map((section) => (
          <nav key={section.title} aria-label={section.title}>
            <h2 className="text-base font-bold text-ink">{section.title}</h2>
            <ul className="mt-3 space-y-2">
              {section.links.map((link) => (
                <li key={link.label}>
                  {/* Dark ink text on the grass (more than 6:1 contrast). */}
                  <Link to={link.to} className="focus-ring rounded text-sm font-semibold text-ink underline-offset-4 hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* The bottom bar with the copyright line, on darker soil. */}
      <div className="border-t-[3px] border-ink bg-wood-700 text-paper">
        <p className="container-page py-5 text-center text-xs font-medium sm:text-left">© {year} SkillForge. All rights reserved.</p>
      </div>
    </footer>
  );
}
