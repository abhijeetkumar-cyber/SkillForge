// lazy loads the 3D world only when needed; Suspense shows the CSS world meanwhile.
import { lazy, Suspense } from 'react';
// Catches a 3D failure (no WebGL): the CSS world then stays.
import SceneErrorBoundary from '@/components/home/SceneErrorBoundary';
// The CSS and SVG world.
import WorldFallback from '@/components/world/WorldFallback';
// The role values: staff get no 3D world (their pages stay plain).
import { ROLES } from '@/constants/roles';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// The island on screen, and the "less motion" setting.
import { useCurrentStation } from '@/hooks/useWorldStation';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
// cn joins class names.
import { cn } from '@/lib/cn';

// three.js is big: the world downloads after the page text, in its own file.
const WorldCanvas = lazy(() => import('@/components/world/WorldCanvas'));

/**
 * The world behind every page: fixed to the screen, under all content (-z-10),
 * hidden from screen readers (decoration only; every fact is also in the page text).
 * The CSS world shows first; the 3D world fades in over it once loaded.
 *
 * Since 4.47 it is the original island world again (floating islands, the wandering snake, clouds,
 * pollen, camera flights), in the landing page colours. Two additions keep learning easy:
 * a soft shade at the top keeps the ivory page titles readable, and on a lesson page a deep green
 * cover hides the world (the lesson island stays behind it, and the world stops drawing).
 */
export default function WorldBackdrop() {
  const station = useCurrentStation();
  const reduceMotion = usePrefersReducedMotion();
  const { user } = useAuth();
  // The staff workspace has no world: a plain page and no 3D code at all.
  // The page colour and the deep greens below are tokens (index.css and src/tokens.css), not colour values.
  if (station === 'office') {
    return <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-(--sf-office-bg)" />;
  }
  // The homepage draws its own 3D forest. Behind the rest of that page, a still deep green.
  if (station === 'forest') {
    return <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(var(--color-forest-900),var(--color-forest-950))]" />;
  }
  // Staff on their own "My training" pages: a still deep green, no 3D (staff pages stay plain).
  if (user && user.role !== ROLES.EMPLOYEE) {
    return <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-[linear-gradient(var(--color-forest-900),var(--color-forest-950))]" />;
  }
  // The lesson page shows the course island under a cover, so nothing moves behind the lesson.
  const focus = station === 'lesson';
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <WorldFallback />
      <SceneErrorBoundary>
        <Suspense fallback={null}>
          {/* enter-fade (index.css) fades the canvas in over the CSS world. */}
          <div className="enter-fade absolute inset-0">
            <WorldCanvas station={focus ? 'course' : station} animate={!reduceMotion && !focus} />
          </div>
        </Suspense>
      </SceneErrorBoundary>
      {/* The shade: darker at the top (under the page titles), clear in the middle, a little darker at the bottom. */}
      <div className="absolute inset-0 bg-[linear-gradient(color-mix(in_oklab,var(--color-forest-950)_60%,transparent),color-mix(in_oklab,var(--color-forest-950)_5%,transparent)_42%,color-mix(in_oklab,var(--color-forest-950)_20%,transparent))]" />
      {/* The lesson cover: it fades in on a lesson page and out on the other pages. */}
      <div className={cn('absolute inset-0 bg-[linear-gradient(var(--color-forest-900),var(--color-forest-950))] transition-opacity duration-700 ease-out-strong motion-reduce:transition-none', focus ? 'opacity-100' : 'opacity-0')} />
    </div>
  );
}
