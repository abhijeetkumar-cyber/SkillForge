// lucide icons for the activity kinds and the badges.
import { Apple, Book, BookOpen, CirclePlay, Flag, Hammer, ListChecks, PenLine, Target, Trophy } from 'lucide-react';
// The activity kinds.
import { ACTIVITY_TYPES } from '@/constants/learning';

/** The icon of each activity kind. */
export const ACTIVITY_ICONS = {
  [ACTIVITY_TYPES.LESSON]: BookOpen,
  [ACTIVITY_TYPES.VIDEO]: CirclePlay,
  [ACTIVITY_TYPES.QUIZ]: ListChecks,
  [ACTIVITY_TYPES.ASSIGNMENT]: PenLine,
};

/**
 * The look of each activity kind in the world: each kind is a "place" on the course island.
 *   place:  what the activity is drawn as (a book, a cinema, a challenge board, a workbench)
 *   chip:   the sticker colour (Tailwind classes, ink text stays readable on all of them)
 *   accent: the colour of its 3D checkpoint flag
 */
export const ACTIVITY_LOOKS = {
  [ACTIVITY_TYPES.LESSON]: { place: 'Storybook', chip: 'bg-sky-200', accent: '#7cc6ff' },
  [ACTIVITY_TYPES.VIDEO]: { place: 'Cinema', chip: 'bg-pink-200', accent: '#ff8fb8' },
  [ACTIVITY_TYPES.QUIZ]: { place: 'Challenge board', chip: 'bg-sun-300', accent: '#ffb84d' },
  [ACTIVITY_TYPES.ASSIGNMENT]: { place: 'Workbench', chip: 'bg-violet-200', accent: '#b38cff' },
};

/** The icon of each badge. The service sends the icon name. */
export const BADGE_ICONS = {
  apple: Apple,
  hammer: Hammer,
  book: Book,
  target: Target,
  flag: Flag,
  trophy: Trophy,
};
