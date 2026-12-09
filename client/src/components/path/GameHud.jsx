// Icons for the four stats: apple, lightning (XP), level flag and clock.
import { Apple, Clock, Flag, Zap } from 'lucide-react';
// A number that counts up like a score.
import AnimatedNumber from '@/components/path/AnimatedNumber';
// The level names.
import { PATH_STAGE_LABELS } from '@/constants/learningPaths';

/**
 * The game "heads-up display": four stat tiles above the board.
 * progress:     the progress object from learningPathService.
 * stages:       the level list from learningPathService (to find the current level number).
 * reduceMotion: true stops the numbers from counting.
 */
export default function GameHud({ progress, stages, reduceMotion }) {
  // The level the next course is in, or the last level when the path is done.
  const currentStage = stages.find((stage) => stage.id === progress.currentStage) ?? stages[stages.length - 1];
  // The XP bar fill, from 0 to 100.
  const xpPercent = progress.totalXp > 0 ? Math.round((progress.xp / progress.totalXp) * 100) : 0;

  // A description list: each tile is a label (dt) and a value (dd).
  // 2 columns on phones, 4 from the "lg" width.
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {/* Level. */}
      <div className="clay flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 sm:rounded-2xl border-2 border-ink bg-sun-400 text-ink">
          <Flag className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <dt className="text-xs font-bold tracking-wider text-slate-500 uppercase">Level {currentStage.level}</dt>
          <dd className="text-sm font-bold text-ink sm:text-base">
            {progress.isFinished ? 'Path complete' : PATH_STAGE_LABELS[currentStage.id]}
          </dd>
        </div>
      </div>

      {/* XP, with a thin bar that fills toward the total XP of the path. */}
      <div className="clay flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 sm:rounded-2xl bg-orange-500 text-white">
          <Zap className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <dt className="text-xs font-bold tracking-wider text-slate-500 uppercase">XP</dt>
          <dd className="text-base font-bold text-ink">
            {/* The XP counts up 0.5s after a course is done, when the snake bites. */}
            <AnimatedNumber value={progress.xp} delay={0.5} reduceMotion={reduceMotion} />
            <span className="text-xs font-semibold text-slate-500 sm:text-sm"> / {progress.totalXp.toLocaleString('en-IN')}</span>
          </dd>
          {/* The bar is decoration: the numbers above already say the same thing. */}
          <dd className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-orange-100" aria-hidden="true">
            <div className="progress-fill h-full rounded-full bg-orange-500" style={{ '--progress-offset': `${xpPercent - 100}%` }} />
          </dd>
        </div>
      </div>

      {/* Apples (courses) eaten. */}
      <div className="clay flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 sm:rounded-2xl bg-red-500 text-white">
          <Apple className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <dt className="text-xs font-bold tracking-wider text-slate-500 uppercase">Courses done</dt>
          <dd className="text-base font-bold text-ink">
            <AnimatedNumber value={progress.completedCount} delay={0.5} reduceMotion={reduceMotion} />
            <span className="text-sm font-semibold text-slate-500"> / {progress.totalCount}</span>
          </dd>
        </div>
      </div>

      {/* Hours of learning still to go. */}
      <div className="clay flex items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl sm:size-11 sm:rounded-2xl bg-teal-600 text-white">
          <Clock className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <dt className="text-xs font-bold tracking-wider text-slate-500 uppercase">Hours left</dt>
          <dd className="text-base font-bold text-ink">
            <AnimatedNumber value={progress.hoursLeft} delay={0.5} reduceMotion={reduceMotion} /> h
          </dd>
        </div>
      </div>
    </dl>
  );
}
