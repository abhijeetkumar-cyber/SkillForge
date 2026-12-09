// Outlet is the place where the child page (login or invite) shows.
// ScrollRestoration resets the scroll position when the URL changes.
import { Outlet, ScrollRestoration } from 'react-router';
// Three icons from lucide-react, used in the signboard list.
import { BadgeCheck, Route, ShieldCheck } from 'lucide-react';
// The SkillForge logo (it also links to the home page).
import Logo from '@/components/layout/Logo';
// cn joins CSS class names (here: the shared sticker box classes and the colour of each item).
import { cn } from '@/lib/cn';
// Flies the 3D world camera to the island of this page.
import useWorldStation from '@/hooks/useWorldStation';

// The three selling points on the signboard. Each item has an icon component, a text
// and the sticker colour of its icon box.
// The list is outside the component, so React does not make it again on every render.
const HIGHLIGHTS = [
  { icon: ShieldCheck, text: 'Mandatory policy training with due dates and reminders', tone: 'bg-grass-300' },
  { icon: Route, text: 'A learning path for each job role, from day one to expert', tone: 'bg-sun-300' },
  { icon: BadgeCheck, text: 'Certificates and reports for HR, managers and auditors', tone: 'bg-sky-200' },
];

/**
 * Frame of the login and accept-invite pages, at the gate island of the 3D world.
 * The form sits on a paper panel on the left; from 1024 pixels wide a wooden
 * signboard with the selling points stands on the right. Nothing here paints a
 * full-screen background, so the world shows through around both.
 */
export default function AuthLayout() {
  // Fly the camera to the gate island ("auth") while a login or invite page is open.
  useWorldStation('auth');

  // A grid that fills the screen height. On large screens (lg, 1024px) it has two columns.
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Left column: logo, the page form and a small footer. */}
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        {/* Top of the left column: the logo on a small paper sticker, so it reads well over the world. */}
        <header>
          <div className="inline-flex rounded-2xl border-2 border-ink bg-paper px-3 py-2 shadow-[0_3px_0_0_var(--color-ink)]">
            <Logo />
          </div>
        </header>

        {/* The middle area grows (flex-1) and centers the form. */}
        <main id="main-content" className="flex flex-1 items-center justify-center py-10">
          {/* The paper panel that holds the form. max-w-md keeps it narrow and easy to read. */}
          {/* enter: a one-time fade and rise when the page opens (a fade only with less motion). */}
          <div className="toon-panel enter w-full max-w-md p-6 sm:p-8">
            {/* The current page (LoginPage or AcceptInvitePage) renders here. */}
            <Outlet />
          </div>
        </main>

        {/* Copyright line on a small paper tag, so the dark text stays readable over the world. */}
        {/* new Date().getFullYear() puts the current year in the text. */}
        <footer className="text-center">
          <p className="toon-tag inline-block font-sans font-medium">
            &copy; {new Date().getFullYear()} SkillForge. All rights reserved.
          </p>
        </footer>
      </div>

      {/* Right column: the wooden signboard. "hidden" hides it on small screens, */}
      {/* and "lg:flex" shows it from 1024px. aria-label names it for screen readers. */}
      {/* No background here: the 3D world shows behind the board. */}
      <aside
        aria-label="Why teams train with SkillForge"
        className="hidden px-12 py-16 lg:flex lg:flex-col lg:items-center lg:justify-center"
      >
        {/* The board and its two posts. pb-8 leaves room for the posts under the board. */}
        {/* --delay starts its entrance a little after the form panel, for a short stagger. */}
        <div className="enter relative w-full max-w-md pb-8" style={{ '--delay': '120ms' }}>
          {/* The two wooden posts under the board. Decoration only. */}
          <span className="absolute bottom-0 left-12 h-14 w-4 rounded-b-md border-x-[3px] border-b-[3px] border-ink bg-wood-500" aria-hidden="true" />
          <span className="absolute right-12 bottom-0 h-14 w-4 rounded-b-md border-x-[3px] border-b-[3px] border-ink bg-wood-500" aria-hidden="true" />

          {/* The board itself: dark wood with paper-coloured text (toon-sign in index.css). */}
          <div className="toon-sign relative px-8 py-9">
            {/* The two nail heads in the top corners. Decoration only. */}
            <span className="absolute top-3.5 left-3.5 size-2.5 rounded-full bg-wood-500" aria-hidden="true" />
            <span className="absolute top-3.5 right-3.5 size-2.5 rounded-full bg-wood-500" aria-hidden="true" />

            {/* A small line over the heading, in light sun yellow. */}
            <p className="font-display text-sm font-semibold tracking-wide text-sun-200 uppercase">The gate of the world</p>
            {/* text-paper overrides the ink colour that every h2 gets from index.css. */}
            <h2 className="mt-1 text-3xl font-bold text-balance text-paper">Training for every role in your company.</h2>

            {/* The list of highlights. */}
            <ul className="mt-8 space-y-4">
              {/* map() makes one <li> for each item in HIGHLIGHTS. */}
              {/* "icon: Icon" renames the field to Icon, because a JSX component name must start with a capital letter. */}
              {/* key={text} gives React a unique id for each list item. */}
              {HIGHLIGHTS.map(({ icon: Icon, text, tone }) => (
                <li key={text} className="flex items-center gap-4">
                  {/* A small coloured sticker box with the icon in the center, outlined in ink. */}
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink text-ink shadow-[0_2px_0_0_var(--color-ink)]', tone)}>
                    {/* The icon is only decoration, so screen readers skip it. */}
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {/* The highlight text in light sand (about 6:1 on the dark wood). */}
                  <span className="font-medium text-sand-100">{text}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* A short quote from an employee, on a paper note pinned to the board. */}
          {/* -rotate-2 tilts the note a little, like a note stuck on by hand. */}
          {/* <figure> groups the quote and the name. */}
          <figure className="relative mx-6 -mt-4 -rotate-2 rounded-2xl border-[3px] border-ink bg-paper p-5 shadow-[0_4px_0_0_var(--color-ink)]">
            {/* The red pin at the top of the note. float-bob moves it up and down slowly (it stays still with less motion). */}
            <span className="float-bob absolute -top-3 left-1/2 -ml-2.5 size-5 rounded-full border-2 border-ink bg-berry-500" aria-hidden="true" />
            {/* &ldquo; and &rdquo; are the curly opening and closing quote marks. */}
            <blockquote className="text-slate-700">
              &ldquo;My onboarding plan was ready on day one: HR policies, security basics and the tools my team
              uses.&rdquo;
            </blockquote>
            {/* The name and job of the person who said the quote. */}
            <figcaption className="mt-3 font-display text-sm font-semibold text-ink">Meera, Software Engineer</figcaption>
          </figure>
        </div>
      </aside>

      {/* Handles the scroll position when the URL changes. It draws nothing. */}
      <ScrollRestoration />
    </div>
  );
}
