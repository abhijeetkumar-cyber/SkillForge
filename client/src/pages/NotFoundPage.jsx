// Link changes the URL without a full page reload. useLocation gives the current URL.
import { Link, useLocation } from 'react-router';
// Icons from lucide-react: a compass for the signboard and one icon per way back.
import { BookOpen, Compass, House, LayoutDashboard, MapPinOff } from 'lucide-react';
// The page title as a wooden signboard standing in the world.
import WorldSignboard from '@/components/world/WorldSignboard';
// A function that makes button classes, for links that look like buttons.
import { buttonClasses } from '@/components/ui';
// Flies the 3D world camera to the island of this page.
import useWorldStation from '@/hooks/useWorldStation';

// The ways back onto the path. Each one has an address, a text, an icon and a button style.
// The list is outside the component, so React does not make it again on every render.
// /dashboard and /courses need a login; without one, the router sends the person to /login first.
const WAYS_BACK = [
  { to: '/', label: 'Go to home page', icon: House, variant: 'primary' },
  { to: '/dashboard', label: 'Open your dashboard', icon: LayoutDashboard, variant: 'secondary' },
  { to: '/courses', label: 'Browse courses', icon: BookOpen, variant: 'outline' },
];

/** The 404 page. The router shows it for any URL that no route matches ("*"). */
export default function NotFoundPage() {
  // Fly the camera to the small lost island with a signpost.
  useWorldStation('lost');
  // pathname is the path part of the URL, for example "/wrong-page".
  const { pathname } = useLocation();

  // aria-label names the section "Page not found" for screen readers.
  // No background here: the 3D world shows around the signboard and the note.
  return (
    <section className="container-page grid max-w-3xl gap-6 py-12 sm:py-20" aria-label="Page not found">
      {/* React 19 moves a <title> element into the page <head>: this is the browser tab text. */}
      <title>Page not found | SkillForge</title>

      {/* The wooden signboard with the h1. enter: a one-time fade and rise (a fade only with less motion). */}
      <WorldSignboard
        className="enter"
        eyebrow="404 · Lost island"
        title="You wandered off the path"
        description="This trail does not lead anywhere. Pick a way back below."
        icon={Compass}
      />

      {/* A paper note under the sign with the wrong address and the ways back. */}
      {/* --delay starts its entrance a little after the signboard, for a short stagger. */}
      <div className="toon-panel enter p-6 sm:p-8" style={{ '--delay': '100ms' }}>
        {/* The wrong address, next to a small "no place" pin sticker. */}
        <div className="flex items-start gap-3">
          {/* A berry-red sticker with the pin icon. Decoration only (aria-hidden). */}
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border-2 border-ink bg-berry-500 text-paper shadow-[0_2px_0_0_var(--color-ink)]" aria-hidden="true">
            <MapPinOff className="size-5" />
          </span>
          {/* Shows the wrong path inside a <code> element. break-all lets a long path wrap. */}
          <p className="min-w-0 text-slate-700">
            We could not find{' '}
            <code className="rounded-md border border-ink/30 bg-sand-100 px-1.5 py-0.5 text-sm font-semibold break-all text-ink">{pathname}</code>. It may
            have moved, or the link may be wrong.
          </p>
        </div>

        {/* The ways back: one column on phones, one row from the sm size (640px). */}
        <nav aria-label="Ways back" className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {/* One link per way back, styled as a cartoon button with buttonClasses(). */}
          {/* "icon: Icon" renames the field, because a JSX component name must start with a capital letter. */}
          {WAYS_BACK.map(({ to, label, icon: Icon, variant }) => (
            <Link key={to} to={to} className={buttonClasses({ variant })}>
              {/* The icon is only decoration, so screen readers skip it. */}
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </section>
  );
}
