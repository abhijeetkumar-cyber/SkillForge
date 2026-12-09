// Link opens a course page without a full reload.
import { Link } from 'react-router';
// Status icons.
import { Check, Lock, MapPin, Star } from 'lucide-react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The colour and icon of each status.
const STATUS_LOOKS = {
  completed: { dot: 'bg-grass-300', Icon: Check, word: 'Completed' },
  current: { dot: 'bg-sun-300', Icon: Star, word: 'In progress' },
  upcoming: { dot: 'bg-sky-200', Icon: MapPin, word: 'Up next' },
  locked: { dot: 'bg-slate-200', Icon: Lock, word: 'Locked' },
};

/**
 * The label of one checkpoint: a small sticker with a status dot, the title and one line
 * (like "40% · 12 lessons"). It is a real link (or button), so keyboard and screen reader
 * users can open every course. On phones only the dot and number show, to keep the path clear.
 *
 * checkpoint: { title, subtitle, status, to?, onSelect? }. number: its place on the path.
 * onHover(index or null): tells the 3D checkpoint to grow.
 */
export default function CheckpointLabel({ checkpoint, number, onHover, compact = false }) {
  const look = STATUS_LOOKS[checkpoint.status] ?? STATUS_LOOKS.upcoming;
  const { Icon } = look;
  // The full sentence for screen readers.
  const name = `${number}. ${checkpoint.title}, ${look.word}${checkpoint.subtitle ? `, ${checkpoint.subtitle}` : ''}`;
  const events = {
    onMouseEnter: () => onHover(number - 1),
    onMouseLeave: () => onHover(null),
    onFocus: () => onHover(number - 1),
    onBlur: () => onHover(null),
    'aria-label': name,
    // The sticker rises 2px on hover (mouse devices only) and on keyboard focus.
    className: cn(
      'group toon-tag focus-ring flex items-center gap-1.5 py-1 pr-2.5 pl-1 text-left transition-[translate,background-color] duration-150 ease-out-strong hover:-translate-y-0.5 hover:bg-sand-100 focus-visible:-translate-y-0.5',
      checkpoint.status === 'current' && 'bg-sun-200',
    ),
  };
  const content = (
    <>
      {/* The status dot with its number or icon. */}
      <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink text-[0.6875rem] font-bold', look.dot)} aria-hidden="true">
        {checkpoint.status === 'completed' || checkpoint.status === 'locked' ? <Icon className="size-3.5" /> : number}
      </span>
      {/* The words: hidden on small screens. In compact mode (a crowded path) they show only on hover or keyboard focus. */}
      <span className={cn('min-w-0', compact ? 'hidden sm:group-hover:block sm:group-focus-visible:block' : 'hidden sm:block')} aria-hidden="true">
        <span className="block max-w-[8.5rem] truncate text-xs leading-tight">{checkpoint.title}</span>
        {checkpoint.subtitle && <span className="block max-w-[8.5rem] truncate text-[0.6875rem] font-medium text-slate-600">{checkpoint.subtitle}</span>}
      </span>
    </>
  );
  // A link when the checkpoint has a page, else a button.
  if (checkpoint.to) {
    return (
      <Link to={checkpoint.to} {...events}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={checkpoint.onSelect} {...events}>
      {content}
    </button>
  );
}
