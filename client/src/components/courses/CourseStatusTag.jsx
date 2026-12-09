// Status icons.
import { Check, Lock, MapPin, Star } from 'lucide-react';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The colour, icon and words of each place on the pathway (the service decides the place).
const LOOKS = {
  completed: { className: 'bg-grass-300', Icon: Check, word: 'Completed' },
  current: { className: 'bg-sun-300', Icon: Star, word: 'You are here' },
  upcoming: { className: 'bg-sky-200', Icon: MapPin, word: 'Up next' },
  locked: { className: 'bg-slate-200', Icon: Lock, word: 'Not enrolled' },
};

/** A small sticker with the place of a course on the learner's pathway. */
export default function CourseStatusTag({ status, className }) {
  const look = LOOKS[status] ?? LOOKS.upcoming;
  return (
    <span className={cn('toon-tag inline-flex items-center gap-1', look.className, className)}>
      <look.Icon className="size-3.5" aria-hidden="true" />
      {look.word}
    </span>
  );
}
