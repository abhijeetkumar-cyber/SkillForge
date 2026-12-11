// Link goes back to the parent page.
import { Link } from 'react-router';
// The back arrow.
import { ChevronLeft } from 'lucide-react';

/**
 * The top of a staff page: an optional back link, the title (the page's only h1), a short
 * description, extra details (badges) and the page actions on the right.
 */
export default function PageHeader({ title, description, back, meta, actions }) {
  return (
    // after: a short champagne gold line on the left of the bottom border (the accent of every staff page).
    <header className="relative flex flex-col gap-4 border-b border-zinc-200 pb-5 after:absolute after:-bottom-px after:left-0 after:h-0.5 after:w-12 after:rounded-full after:bg-gold-500 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-2 inline-flex items-center gap-1 rounded text-sm text-zinc-600 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-emerald-700">
            <ChevronLeft className="size-4" aria-hidden="true" />
            {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-semibold break-words">{title}</h1>
        {description && <p className="mt-1 max-w-3xl text-sm text-zinc-600">{description}</p>}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
