// Link opens a level; useMatches gives the matched routes of the address.
import { Link, useMatches } from 'react-router';
// The separator icon.
import { ChevronRight } from 'lucide-react';

/**
 * The breadcrumb trail of the workspace, made from the routes: each route with handle.crumb adds
 * one level ("Workspace › Trainees › Profile › Learning path"). The last level is the open page
 * (aria-current="page", not a link). Nothing shows on the workspace home (one level only).
 */
export default function Breadcrumbs() {
  // Every matched route, parent first; keep the ones that name a level.
  const crumbs = useMatches().filter((match) => match.handle?.crumb);
  if (crumbs.length < 2) return null;
  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-zinc-500">
        {crumbs.map((match, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li key={match.id} className="flex items-center gap-1">
              {index > 0 && <ChevronRight className="size-3.5 text-zinc-400" aria-hidden="true" />}
              {isLast ? (
                <span aria-current="page" className="font-medium text-zinc-800">{match.handle.crumb}</span>
              ) : (
                <Link to={match.pathname} className="rounded hover:text-zinc-900 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700">
                  {match.handle.crumb}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
