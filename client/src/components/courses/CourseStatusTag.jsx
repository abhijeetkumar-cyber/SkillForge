// Status icons.
import { Check, Lock, MapPin, Star } from 'lucide-react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The colour, icon and words of each place on the learner's path (the service decides the place):
// gold for completed, emerald for the current course, soft sage for the next ones, grey for browse only.
const LOOKS = {
  completed: { className: 'border-gold-500/40 bg-gold-200/50 text-gold-700', Icon: Check, word: 'Completed' },
  current: { className: 'border-forest-700 bg-forest-700 text-white', Icon: Star, word: 'In progress' },
  upcoming: { className: 'border-forest-700/20 bg-forest-100 text-forest-700', Icon: MapPin, word: 'Up next' },
  // Not assigned to the learner: browse only.
  locked: { className: 'border-slate-200 bg-slate-100 text-slate-600', Icon: Lock, word: 'Browse only' },
};

/** A small label with the place of a course on the learner's path. */
export default function CourseStatusTag({ status, className }) {
  const look = LOOKS[status] ?? LOOKS.upcoming;
  return (
    <span className={cn('toon-tag inline-flex items-center gap-1', look.className, className)}>
      <look.Icon className="size-3.5" aria-hidden="true" />
      {look.word}
    </span>
  );
}
