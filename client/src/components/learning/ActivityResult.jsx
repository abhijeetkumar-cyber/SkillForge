// motion animates the result: the check pops and the lines rise in turn.
import { motion } from 'motion/react';
// The icons.
import { CircleCheck, Sparkles, Zap } from 'lucide-react';
// The app button.
import { Button } from '@/components/ui';
// The badge icons.
import { BADGE_ICONS } from '@/components/learning/learningIcons';

// The stagger of the lines.
const list = { hidden: {}, shown: { transition: { staggerChildren: 0.08 } } };
const line = { hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] } } };

/**
 * The "activity completed" view inside the activity dialog.
 * result: the completeActivity answer (the service saved the work). onContinue: closes the dialog
 * and returns to the course path, where the snake then eats this checkpoint's apple.
 */
export default function ActivityResult({ result, onContinue }) {
  return (
    <motion.div className="flex flex-col items-center gap-3 py-2 text-center" variants={list} initial="hidden" animate="shown">
      {/* The check: it scales in from 80% (never from 0) with a little bounce. */}
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', duration: 0.45, bounce: 0.4 }}
        className="grid size-16 place-items-center rounded-full border-[3px] border-ink bg-grass-300 text-ink shadow-[0_3px_0_0_var(--color-ink)]"
      >
        <CircleCheck className="size-9" aria-hidden="true" />
      </motion.div>
      {/* role="status": screen readers say the result. */}
      <motion.p variants={line} role="status" className="font-display text-2xl font-bold text-ink">
        Activity complete!
      </motion.p>
      {/* The XP, and the quiz score when there is one. */}
      <motion.p variants={line} className="flex items-center gap-1.5 font-display text-lg font-bold text-wood-700">
        <Zap className="size-5" aria-hidden="true" />+{result.xpAwarded} XP
        {result.score !== null && <span className="text-sm font-medium text-slate-600"> · Quiz score {result.score}%</span>}
      </motion.p>
      <motion.p variants={line} className="text-sm text-slate-600">
        Saved. You have finished {result.learning.progress.completedCount} of {result.learning.progress.totalCount} activities ({result.learning.progress.percent}%).
      </motion.p>
      {/* A new stage. */}
      {result.stageUp && (
        <motion.p variants={line} className="toon-tag flex items-center gap-1.5 bg-sky-200 px-3 py-1 text-sm">
          <Sparkles className="size-4" aria-hidden="true" /> New level: {result.stageUp.level} · {result.stageUp.name}
        </motion.p>
      )}
      {/* New badges. */}
      {result.newAchievements.length > 0 && (
        <motion.ul variants={line} className="flex flex-wrap justify-center gap-2" aria-label="New badges">
          {result.newAchievements.map((badge) => {
            const Icon = BADGE_ICONS[badge.icon];
            return (
              <li key={badge.id} className="toon-tag flex items-center gap-1.5 bg-sun-300 px-3 py-1 text-sm">
                <Icon className="size-4" aria-hidden="true" /> {badge.name}
              </li>
            );
          })}
        </motion.ul>
      )}
      {/* Back to the course path. autoFocus puts the keyboard here, so Enter continues. */}
      <motion.div variants={line} className="mt-2 w-full">
        <Button variant="game" fullWidth onClick={onContinue} autoFocus>
          {result.courseCompleted ? 'Celebrate the course' : 'Back to the course path'}
        </Button>
      </motion.div>
    </motion.div>
  );
}
