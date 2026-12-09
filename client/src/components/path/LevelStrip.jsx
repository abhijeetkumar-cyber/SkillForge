// A check mark for a finished level.
import { CheckCircle2 } from 'lucide-react';
// One colour per level, the same as the board cells.
import { STAGE_THEME } from '@/components/path/stageTheme';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * The five levels of the path in a row, with a check mark on each finished level.
 * It is also the colour legend of the board cells.
 * stages:         the level list from learningPathService.
 * currentStageId: the level of the next course (it gets a dark outline), or null when done.
 */
export default function LevelStrip({ stages, currentStageId }) {
  // An ordered list, because the levels have an order. It scrolls sideways on narrow phones.
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="Levels of this path">
      {stages.map((stage) => {
        // true when every course of this level is done.
        const isDone = stage.courseCount > 0 && stage.completedCount === stage.courseCount;
        // true when the next course is in this level.
        const isCurrent = stage.id === currentStageId;
        return (
          // aria-current marks the level the learner is in now.
          <li
            key={stage.id}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-sm font-bold',
              STAGE_THEME[stage.id].chip,
              isCurrent && 'border-ink',
            )}
          >
            {/* The level colour dot, or a check mark when the level is done. */}
            {isDone ? (
              <CheckCircle2 className="size-4" aria-hidden="true" />
            ) : (
              <span className="size-2.5 rounded-full" style={{ backgroundColor: STAGE_THEME[stage.id].dot }} aria-hidden="true" />
            )}
            {/* "L2 Foundations". */}
            <span>
              L{stage.level} {stage.label}
            </span>
            {/* "3/4": courses done in this level. */}
            <span className="font-semibold tabular-nums opacity-75">
              {stage.completedCount}/{stage.courseCount}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
