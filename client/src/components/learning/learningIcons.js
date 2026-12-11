// lucide icons for the activity kinds.
import { BookOpen, CirclePlay, ListChecks, PenLine, Wrench } from 'lucide-react';
// The activity kinds.
import { ACTIVITY_TYPES } from '@/constants/learning';

/** The icon of each activity kind. */
export const ACTIVITY_ICONS = {
  [ACTIVITY_TYPES.LESSON]: BookOpen,
  [ACTIVITY_TYPES.VIDEO]: CirclePlay,
  [ACTIVITY_TYPES.QUIZ]: ListChecks,
  [ACTIVITY_TYPES.ASSIGNMENT]: PenLine,
  [ACTIVITY_TYPES.PRACTICAL]: Wrench,
};
