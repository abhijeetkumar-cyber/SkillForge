// motion animates a badge when it is earned.
import { motion } from 'motion/react';
// The icon of each badge.
import { BADGE_ICONS } from '@/components/learning/learningIcons';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * The achievement badges as stickers: earned ones in sun yellow with an ink outline, the rest as dashed outlines.
 * achievements: [{ id, name, description, icon, earned }].
 */
export default function BadgeGrid({ achievements }) {
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label="Achievement badges">
      {achievements.map((badge) => {
        const Icon = BADGE_ICONS[badge.icon];
        return (
          // title shows the description on mouse hover; the sr-only text says it to screen readers.
          <li key={badge.id} title={`${badge.name}: ${badge.description}`}>
            {/* When a badge becomes earned, it pops in from 80% size (never from 0). */}
            <motion.div
              initial={false}
              animate={badge.earned ? { scale: [0.8, 1.08, 1], opacity: 1 } : { scale: 1, opacity: 0.8 }}
              transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
              className={cn(
                'flex h-full flex-col items-center gap-1 rounded-2xl border-2 p-2 text-center',
                badge.earned ? 'border-ink bg-sun-200 text-ink shadow-[0_2px_0_0_var(--color-ink)]' : 'border-dashed border-ink/30 bg-paper text-slate-500',
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              <span className="font-display text-[0.6875rem] leading-tight font-semibold">{badge.name}</span>
              <span className="sr-only">{badge.earned ? ', earned' : `, not earned yet: ${badge.description}`}</span>
            </motion.div>
          </li>
        );
      })}
    </ul>
  );
}
