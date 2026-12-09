// Link is a router link: it changes the page without a full page reload.
import { Link } from 'react-router';
// The anvil icon from the lucide-react icon set.
import { Anvil } from 'lucide-react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// className: extra CSS classes from the parent.
// onClick: an optional function to run on click. The Navbar uses it to close the mobile menu.
export default function Logo({ className, onClick }) {
  // The whole logo is a link to the home page "/".
  // aria-label gives screen readers a clear name for the link.
  return (
    <Link to="/" onClick={onClick} className={cn('focus-ring group inline-flex items-center gap-2 rounded-xl', className)} aria-label="SkillForge home">
      {/* A sun-yellow sticker with the anvil. It tilts a little on hover (mouse devices only). */}
      <span className="grid size-9 place-items-center rounded-xl border-2 border-ink bg-sun-400 text-ink shadow-[0_3px_0_0_var(--color-ink)] transition-transform duration-200 ease-out-strong group-hover:-rotate-6">
        {/* aria-hidden: the icon is only decoration, so screen readers skip it. */}
        <Anvil className="size-5" aria-hidden="true" />
      </span>
      {/* The name "SkillForge" in the rounded display font. */}
      <span className="font-display text-xl font-bold tracking-tight text-ink">
        Skill<span className="text-wood-500">Forge</span>
      </span>
    </Link>
  );
}
