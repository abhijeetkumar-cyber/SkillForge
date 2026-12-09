// The level ids, used as keys below.
import { PATH_STAGES } from '@/constants/learningPaths';

/**
 * One colour theme per level, shared by the board tiles (SVG fill values)
 * and the level strip (Tailwind classes), so a level has the same colour everywhere.
 *
 * tile:   the fill of the board cells of this level.
 * dot:    a stronger colour, for markers and the legend dot.
 * chip:   Tailwind classes for the level chip (light background, dark text with 4.5:1 contrast).
 */
export const STAGE_THEME = {
  [PATH_STAGES.ONBOARDING]: { tile: '#e0f2fe', dot: '#0284c7', chip: 'bg-sky-100 text-sky-900 border-sky-200' },
  [PATH_STAGES.FOUNDATIONS]: { tile: '#ede9fe', dot: '#7c3aed', chip: 'bg-violet-100 text-violet-900 border-violet-200' },
  [PATH_STAGES.CORE]: { tile: '#fef3c7', dot: '#d97706', chip: 'bg-amber-100 text-amber-900 border-amber-200' },
  [PATH_STAGES.ADVANCED]: { tile: '#fce7f3', dot: '#db2777', chip: 'bg-pink-100 text-pink-900 border-pink-200' },
  [PATH_STAGES.PROJECT]: { tile: '#ccfbf1', dot: '#0d9488', chip: 'bg-teal-100 text-teal-900 border-teal-200' },
};
