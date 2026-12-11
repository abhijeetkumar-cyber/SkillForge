// Link makes a number clickable when it has a list behind it.
import { Link } from 'react-router';

/** One number with its label, for the stat rows. to: optional link to the list behind the number. */
export default function StatCard({ label, value, hint, to }) {
  const body = (
    <>
      {/* A short champagne gold mark before the label: the one accent of the card. */}
      <p className="flex items-center gap-2 text-sm text-zinc-600">
        <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-gold-500" />
        {label}
      </p>
      <p className="mt-1.5 text-2xl font-semibold text-zinc-900 tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
    </>
  );
  if (to) {
    return (
      <Link to={to} className="staff-panel block p-4 hover:border-zinc-300 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-emerald-700">
        {body}
      </Link>
    );
  }
  return <div className="staff-panel p-4">{body}</div>;
}
