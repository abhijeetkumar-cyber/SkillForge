// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// The anvil icon from the lucide-react icon set.
import { Anvil } from 'lucide-react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// className: extra CSS classes from the parent.
// onClick: an optional function to run on click. The Navbar uses it to close the mobile menu.
// to: where the logo goes (the home page "/" by default; the app sidebar passes the role's home).
// onDark: true on a deep green surface (the learner sidebar): the name is ivory instead of deep green.
export default function Logo({ className, onClick, to = '/', onDark = false }) {
  // The whole logo is a link, to the home page "/" unless the parent gives another address.
  return (
    <Link
      to={to}
      onClick={onClick}
      className={cn('group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold-500', className)}
      aria-label="SkillForge home"
    >
      {/* The mark: a soft gold anvil on deep forest green with a thin gold edge (the landing family). */}
      <span className="grid size-9 place-items-center rounded-xl bg-forest-900 text-gold-200 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-gold-500)_45%,transparent)]">
        {/* aria-hidden: the icon is only decoration, so screen readers skip it. */}
        <Anvil className="size-[1.1rem]" aria-hidden="true" />
      </span>
      {/* The name "SkillForge" in the editorial serif. */}
      <span className={cn('font-serif text-xl font-medium tracking-tight', onDark ? 'text-ivory-50' : 'text-forest-900')}>
        Skill<span className={onDark ? 'text-gold-200' : 'text-gold-700'}>Forge</span>
      </span>
    </Link>
  );
}
