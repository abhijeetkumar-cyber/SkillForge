// lazy loads the 3D world only when needed; Suspense shows the CSS world meanwhile.
import { lazy, Suspense } from 'react';
// Catches a 3D failure (no WebGL): the CSS world then stays.
import SceneErrorBoundary from '@/components/home/SceneErrorBoundary';
// The CSS and SVG world.
import WorldFallback from '@/components/world/WorldFallback';
// The island on screen, and the "less motion" setting.
import { useCurrentStation } from '@/hooks/useWorldStation';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';

// three.js is big: the world downloads after the page text, in its own file.
const WorldCanvas = lazy(() => import('@/components/world/WorldCanvas'));

/**
 * The world behind every page: fixed to the screen, under all content (-z-10),
 * hidden from screen readers (decoration only; every fact is also in the page text).
 * The CSS world shows first; the 3D world fades in over it once loaded.
 */
export default function WorldBackdrop() {
  const station = useCurrentStation();
  const reduceMotion = usePrefersReducedMotion();
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <WorldFallback />
      <SceneErrorBoundary>
        <Suspense fallback={null}>
          {/* enter-fade (index.css) fades the canvas in over the CSS world. */}
          <div className="enter-fade absolute inset-0">
            <WorldCanvas station={station} animate={!reduceMotion} />
          </div>
        </Suspense>
      </SceneErrorBoundary>
    </div>
  );
}
