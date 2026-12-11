// Outlet is the place where the child page (login or invite) shows.
// ScrollRestoration resets the scroll position when the URL changes.
import { Outlet, ScrollRestoration } from 'react-router';
// Three icons from lucide-react, used in the list of selling points.
import { BadgeCheck, Route, ShieldCheck } from 'lucide-react';
// The SkillForge logo (it also links to the home page).
import Logo from '@/components/layout/Logo';
// Glides the 3D forest camera to this page's place on the path.
import useWorldStation from '@/hooks/useWorldStation';

// The three selling points beside the form. Each item has an icon component and a text.
// The list is outside the component, so React does not make it again on every render.
const HIGHLIGHTS = [
  { icon: ShieldCheck, text: 'Mandatory policy training with due dates and reminders' },
  { icon: Route, text: 'A learning path for each job role, from day one to expert' },
  { icon: BadgeCheck, text: 'Certificates and reports for HR, managers and auditors' },
];

/**
 * Frame of the login and accept-invite pages, at the edge of the 3D forest (the start of the path).
 * The form sits on an ivory panel on the left; from 1024 pixels wide the selling points stand on the
 * right, in ivory text straight on the forest like the landing page. Nothing here paints a full-screen
 * background, so the forest shows through around both.
 */
export default function AuthLayout() {
  // Glide the forest camera to the edge of the forest ("auth") while a login or invite page is open.
  useWorldStation('auth');

  // A grid that fills the screen height. On large screens (lg, 1024px) it has two columns.
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Left column: logo, the page form and a small footer. */}
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        {/* Top of the left column: the logo in ivory on the forest. */}
        <header>
          <Logo onDark />
        </header>

        {/* The middle area grows (flex-1) and centers the form. */}
        <main id="main-content" className="flex flex-1 items-center justify-center py-10">
          {/* The ivory panel that holds the form. max-w-md keeps it narrow and easy to read. */}
          {/* enter: a one-time fade and rise when the page opens (a fade only with less motion). */}
          <div className="toon-panel enter w-full max-w-md p-6 sm:p-8">
            {/* The current page (LoginPage or AcceptInvitePage) renders here. */}
            <Outlet />
          </div>
        </main>

        {/* Copyright line in soft ivory on the forest. */}
        {/* new Date().getFullYear() puts the current year in the text. */}
        <footer className="text-center">
          <p className="text-xs text-ivory-50/60">
            &copy; {new Date().getFullYear()} SkillForge. All rights reserved.
          </p>
        </footer>
      </div>

      {/* Right column: the selling points. "hidden" hides it on small screens, */}
      {/* and "lg:flex" shows it from 1024px. aria-label names it for screen readers. */}
      {/* No background here: the 3D forest shows behind the text. */}
      <aside
        aria-label="Why teams train with SkillForge"
        className="hidden px-12 py-16 lg:flex lg:flex-col lg:items-center lg:justify-center"
      >
        {/* --delay starts its entrance a little after the form panel, for a short stagger. */}
        <div className="enter w-full max-w-md" style={{ '--delay': '120ms' }}>
          {/* The small gold label over the heading: a short gold line and spaced capitals. */}
          <p className="flex items-center gap-3 text-[0.6875rem] font-semibold tracking-[0.24em] text-gold-200 uppercase">
            <span className="h-px w-8 bg-gold-500" aria-hidden="true" /> SkillForge
          </p>
          {/* text-ivory-50 overrides the deep green that every h2 gets from index.css. */}
          <h2 className="grove-display mt-4 text-5xl text-ivory-50">Training for every role in your company.</h2>

          {/* The list of highlights. */}
          <ul className="mt-10 space-y-5">
            {/* map() makes one <li> for each item in HIGHLIGHTS. */}
            {/* "icon: Icon" renames the field to Icon, because a JSX component name must start with a capital letter. */}
            {/* key={text} gives React a unique id for each list item. */}
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-4">
                {/* A thin gold circle with the icon in soft gold. */}
                <span className="grid size-10 shrink-0 place-items-center rounded-full border border-gold-500/40 text-gold-200">
                  {/* The icon is only decoration, so screen readers skip it. */}
                  <Icon className="size-[1.1rem]" aria-hidden="true" />
                </span>
                {/* The highlight text in soft ivory (about 9:1 on the deep green). */}
                <span className="text-ivory-50/85">{text}</span>
              </li>
            ))}
          </ul>

          {/* A short quote from an employee, on a dark panel with a gold line on its left. */}
          {/* <figure> groups the quote and the name. */}
          <figure className="mt-10 border-l-2 border-gold-500 pl-5">
            {/* &ldquo; and &rdquo; are the curly opening and closing quote marks. */}
            <blockquote className="font-serif text-lg leading-relaxed text-ivory-50/90 italic">
              &ldquo;My onboarding plan was ready on day one: HR policies, security basics and the tools my team
              uses.&rdquo;
            </blockquote>
            {/* The name and job of the person who said the quote. */}
            <figcaption className="mt-3 text-sm text-gold-200">Meera, Software Engineer</figcaption>
          </figure>
        </div>
      </aside>

      {/* Handles the scroll position when the URL changes. It draws nothing. */}
      <ScrollRestoration />
    </div>
  );
}
