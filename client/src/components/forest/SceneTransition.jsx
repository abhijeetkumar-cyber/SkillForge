// useEffect hands the controls to the parent; useRef holds the cover element.
import { useEffect, useRef } from 'react';
// GSAP fades the cover.
import gsap from 'gsap';

/**
 * A deep green cover over the forest for long jumps (to a far place, to the overview, or into a
 * page of the app). It fades in (220ms), the page jumps while it is covered, then it fades out
 * (450ms). This hides the fast replay of the journey that a big jump would show.
 *
 * controllerRef: the parent gets { cover(), reveal() } here; each returns a Promise.
 */
export default function SceneTransition({ controllerRef }) {
  const coverRef = useRef(null);
  useEffect(() => {
    const element = coverRef.current;
    controllerRef.current = {
      cover: () =>
        new Promise((resolve) => {
          gsap.to(element, { autoAlpha: 1, duration: 0.22, ease: 'power2.out', onComplete: resolve });
        }),
      reveal: () =>
        new Promise((resolve) => {
          gsap.to(element, { autoAlpha: 0, duration: 0.45, ease: 'power2.inOut', onComplete: resolve });
        }),
    };
    return () => {
      gsap.killTweensOf(element);
      controllerRef.current = null;
    };
  }, [controllerRef]);
  return (
    // A sticky holder with no height: the cover sits over the screen without taking space in the page.
    <div className="sticky top-0 z-40 h-0">
      <div ref={coverRef} aria-hidden="true" className="invisible h-svh w-full bg-pine-950 opacity-0" />
    </div>
  );
}
