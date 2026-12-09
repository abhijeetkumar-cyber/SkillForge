// React hooks: lazy loads the 3D scene; the others hold layout, refs and the "seen" count.
import { lazy, Suspense, useCallback, useMemo, useRef, useState } from 'react';
// The label of each checkpoint.
import CheckpointLabel from '@/components/pathway/CheckpointLabel';
// The path shape.
import { buildPathway } from '@/components/pathway/pathLayout';
// Catches a 3D failure (no WebGL).
import SceneErrorBoundary from '@/components/home/SceneErrorBoundary';
// The UI kit spinner.
import { Spinner } from '@/components/ui';
// The "less motion" setting.
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// three.js is big: the pathway scene loads in its own file.
const PathwayScene = lazy(() => import('@/components/pathway/PathwayScene'));

/** The saved number of completions the snake has already celebrated, or null. */
function readSeen(key) {
  try {
    const value = localStorage.getItem(`skillforge.pathway.${key}`);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

/**
 * A winding 3D pathway over its own little floating island: each checkpoint is a real course
 * (or lesson), the cartoon snake lies on the path with its head at the active one, and its
 * length follows the real number of completions. When that number goes up (saved by the
 * service), the snake eats the apple and grows. Labels over the checkpoints are real links.
 *
 * checkpoints: [{ id, title, subtitle, status: completed | current | upcoming | locked, to? | onSelect?, accent? }]
 *              in path order, completed ones first.
 * storageKey:  remembers which completions were already celebrated (per user and path).
 * label:       the accessible name of the pathway region.
 * onEatingChange(eating): optional; true while the snake eats and grows, false after.
 */
export default function CoursePathway({ checkpoints, storageKey, label, onEatingChange, className }) {
  const reduceMotion = usePrefersReducedMotion();
  const layout = useMemo(() => buildPathway(checkpoints.length), [checkpoints.length]);
  const completed = checkpoints.filter((checkpoint) => checkpoint.status === 'completed').length;
  // Completions celebrated before; on a first visit, the current count (no replay of old progress).
  const [seenCount] = useState(() => readSeen(storageKey) ?? completed);
  const onSeen = useCallback(
    (count) => {
      try {
        localStorage.setItem(`skillforge.pathway.${storageKey}`, String(count));
      } catch {
        // Storage blocked: the celebration may play again next time.
      }
    },
    [storageKey],
  );
  // The label elements (moved by the scene) and the hovered checkpoint.
  const labelRefs = useRef([]);
  const hoverRef = useRef(null);
  // A crowded path (many checkpoints): labels show only their number, except the current one.
  const crowded = checkpoints.length > 7;
  // true when the 3D scene failed: the labels then show as a plain list.
  const [flat, setFlat] = useState(false);
  const setHover = useCallback((index) => {
    hoverRef.current = index;
  }, []);

  return (
    <section aria-label={label} className={cn('relative', className)}>
      {!flat && (
        // The stage: the 3D scene fills it; labels float over their checkpoints.
        <div className="relative h-[22rem] sm:h-[27rem] lg:h-[31rem]">
          <div className="absolute inset-0" aria-hidden="true">
            <SceneErrorBoundary onError={() => setFlat(true)}>
              <Suspense
                fallback={
                  <div className="grid h-full place-items-center">
                    <Spinner label="Drawing the path" />
                  </div>
                }
              >
                <PathwayScene
                  layout={layout}
                  checkpoints={checkpoints}
                  seenCount={seenCount}
                  onSeen={onSeen}
                  onEatingChange={onEatingChange}
                  labelRefs={labelRefs}
                  hoverRef={hoverRef}
                  animate={!reduceMotion}
                />
              </Suspense>
            </SceneErrorBoundary>
          </div>
          {/* The labels in path order. Each starts clear (opacity 0) until the scene places it. */}
          <ol className="pointer-events-none absolute inset-0">
            {checkpoints.map((checkpoint, index) => (
              <li
                key={checkpoint.id}
                ref={(element) => {
                  labelRefs.current[index] = element;
                }}
                className="absolute top-0 left-0 opacity-0 transition-opacity duration-300 focus-within:z-20 hover:z-20"
              >
                {/* Centred over the point, above it. */}
                <div className="pointer-events-auto -translate-x-1/2 -translate-y-full">
                  <CheckpointLabel checkpoint={checkpoint} number={index + 1} onHover={setHover} compact={crowded && checkpoint.status !== 'current'} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {flat && (
        // No 3D: the same checkpoints as a wrapped list of stickers.
        <ol className="flex flex-wrap gap-2 py-4">
          {checkpoints.map((checkpoint, index) => (
            <li key={checkpoint.id}>
              <CheckpointLabel checkpoint={checkpoint} number={index + 1} onHover={setHover} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
