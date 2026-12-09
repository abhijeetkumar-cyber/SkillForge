// Link changes the URL without a full page reload.
import { Link } from 'react-router';
// Icons: arrow (start title to goal) and clock (hours).
import { ArrowRight, Clock } from 'lucide-react';
// The icon of each track.
import { trackIcon } from '@/components/path/trackIcons';
// UI kit: the card surface and the small label.
import { Badge, Card } from '@/components/ui';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * One career track in the path explorer. The whole card links to the track's board.
 * track:    the track summary from learningPathService.
 * isMine:   true for the learner's own path.
 * isActive: true for the path on the board now.
 */
export default function TrackCard({ track, isMine, isActive }) {
  // The track icon component.
  const Icon = trackIcon(track.icon);
  // The URL of this track's board. The learner's own path uses the plain /path.
  const to = isMine ? '/path' : `/path?track=${track.id}`;

  // An interactive card (it rises on hover). relative: the link below stretches over it.
  return (
    <Card as="article" padding="sm" interactive className={cn('relative flex h-full flex-col', isActive && 'border-orange-400')}>
      {/* The icon and the labels on one row. */}
      <div className="flex items-start justify-between gap-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl border-2 border-ink bg-sky-200 text-ink">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="flex flex-wrap justify-end gap-1">
          {isMine && <Badge variant="success">Your path</Badge>}
          {isActive && !isMine && <Badge variant="warning">Viewing</Badge>}
        </div>
      </div>
      {/* The goal role. The link's ::after box covers the whole card, so the card is one big link. */}
      <h3 className="mt-3 text-base font-bold text-ink">
        <Link to={to} className="focus-ring rounded after:absolute after:inset-0 after:rounded-2xl">
          {track.name}
        </Link>
      </h3>
      {/* From the first job title to the goal role. */}
      <p className="mt-1 flex flex-wrap items-center gap-1 text-xs font-semibold text-slate-500">
        {track.startTitle}
        <ArrowRight className="size-3.5" aria-hidden="true" />
        {track.name}
      </p>
      {/* The one-line description. */}
      <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{track.summary}</p>
      {/* Course count and total hours. */}
      <p className="mt-3 flex items-center gap-3 text-xs font-bold text-slate-700">
        <span>{track.courseCount} courses</span>
        <span className="flex items-center gap-1">
          <Clock className="size-3.5" aria-hidden="true" />
          {track.totalHours} h
        </span>
      </p>
    </Card>
  );
}
