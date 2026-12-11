// Link changes the URL without a full page reload. useLocation gives the current URL.
import { Link, useLocation } from 'react-router';
// Icons from lucide-react: a pin for the wrong address and one icon per way back.
import { BookOpen, House, LayoutDashboard, MapPinOff } from 'lucide-react';
// The page title over the forest.
import GroveHeader from '@/components/grove/GroveHeader';
// A function that makes button classes, for links that look like buttons.
import { buttonClasses } from '@/components/ui';
// Glides the 3D forest camera to this page's place on the path.
import useWorldStation from '@/hooks/useWorldStation';
// useAuth gives the logged-in user, or null.
import { useAuth } from '@/hooks/useAuth';
// The home page of each role.
import { homePathOf } from '@/constants/portal';

// The ways back onto the path. Each one has an address, a text, an icon and a button style.
// The second link is the home page of the role (made from the user).
// It and /courses need a login; without one, the router sends the person to /login first.
function waysBackFor(user) {
  return [
    { to: '/', label: 'Go to home page', icon: House, variant: 'primary' },
    // homePathOf(null) is /dashboard, the trainee home, which asks for a login first.
    { to: homePathOf(user), label: 'Open my work page', icon: LayoutDashboard, variant: 'secondary' },
    { to: '/courses', label: 'Browse courses', icon: BookOpen, variant: 'outline' },
  ];
}

/** The 404 page. The router shows it for any URL that no route matches ("*"). */
export default function NotFoundPage() {
  // Glide the forest camera to the far end of the path.
  useWorldStation('lost');
  // pathname is the path part of the URL, for example "/wrong-page".
  const { pathname } = useLocation();
  // The logged-in user, for the second way back.
  const { user } = useAuth();

  // aria-label names the section "Page not found" for screen readers.
  // No background here: the 3D forest shows around the title and the note.
  return (
    <section className="container-page grid max-w-3xl gap-6 py-12 sm:py-20" aria-label="Page not found">
      {/* React 19 moves a <title> element into the page <head>: this is the browser tab text. */}
      <title>Page not found | SkillForge</title>

      {/* The title with the h1. enter: a one-time fade and rise (a fade only with less motion). */}
      <GroveHeader
        className="enter"
        eyebrow="404 · Page not found"
        title="You wandered off the path"
        description="This trail does not lead anywhere. Pick a way back below."
      />

      {/* An ivory note under the title with the wrong address and the ways back. */}
      {/* --delay starts its entrance a little after the title, for a short stagger. */}
      <div className="toon-panel enter p-6 sm:p-8" style={{ '--delay': '100ms' }}>
        {/* The wrong address, next to a small "no place" pin. */}
        <div className="flex items-start gap-3">
          {/* A soft gold circle with the pin icon. Decoration only (aria-hidden). */}
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-200 text-gold-700" aria-hidden="true">
            <MapPinOff className="size-5" />
          </span>
          {/* Shows the wrong path inside a <code> element. break-all lets a long path wrap. */}
          <p className="min-w-0 text-slate-700">
            We could not find{' '}
            <code className="rounded-md border border-line bg-white px-1.5 py-0.5 text-sm font-semibold break-all text-forest-900">{pathname}</code>. It may
            have moved, or the link may be wrong.
          </p>
        </div>

        {/* The ways back: one column on phones, one row from the sm size (640px). */}
        <nav aria-label="Ways back" className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {/* One link per way back, styled as a button with buttonClasses(). */}
          {/* "icon: Icon" renames the field, because a JSX component name must start with a capital letter. */}
          {waysBackFor(user).map(({ to, label, icon: Icon, variant }) => (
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
