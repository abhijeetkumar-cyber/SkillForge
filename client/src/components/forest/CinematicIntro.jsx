// useRef holds the hero element.
import { useRef } from 'react';
// Link opens a page of the app.
import { Link } from 'react-router';
// GSAP plays the opening; useGSAP cleans it up with the component.
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
// Icons.
import { ArrowDown, ArrowRight } from 'lucide-react';
// The home page of each role.
import { homePathOf } from '@/constants/portal';
// The jump to a section of the page (the same one the navbar uses).
import { jumpToSection } from '@/components/landing/landingJump';
// cn joins class names.
import { cn } from '@/lib/cn';

// Register the React hook with GSAP (once; it is safe to repeat).
gsap.registerPlugin(useGSAP);

// The headline, one line per entry. The second line is set in italic.
const HEADLINE = ['Every skill begins', 'with a journey.'];

/**
 * Builds the opening: short, so the page feels like a site, not a film (about 1.5 seconds until
 * everything can be read and clicked; the serpent's small peek comes a moment later).
 *   0.0s  the forest comes out of the dark, the mist and the dust come in, the camera settles;
 *   0.1s  the eyebrow, then the headline line by line (each line rises out of a mask);
 *   0.6s  the short text, then the buttons, then the explore cue;
 *   1.4s  in the foliage on the right, the serpent peeks out at the path (a small detail).
 * The scene parts change the shared story numbers; the text parts change the hero elements.
 * Only opacity and transform change, so the text never moves the layout.
 */
function buildIntro(state, scope) {
  const select = gsap.utils.selector(scope);
  const timeline = gsap.timeline({ paused: true });
  // The text starts out of sight: the lines below their mask, the rest 14px low.
  timeline.set(select('[data-intro-line]'), { yPercent: 110 }, 0);
  timeline.set(select('[data-intro]'), { autoAlpha: 0, y: 14 }, 0);
  // The forest and the light.
  timeline.to(state, { dawn: 1, duration: 1.6, ease: 'power2.out' }, 0);
  timeline.to(state, { fog: 1, duration: 1.4, ease: 'sine.out' }, 0);
  timeline.to(state, { fireflies: 1, duration: 1.4, ease: 'sine.inOut' }, 0.3);
  timeline.to(state, { introCam: 1, duration: 1.8, ease: 'power3.out' }, 0);
  // The headline.
  timeline.to(select('[data-intro="eyebrow"]'), { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0.05);
  timeline.to(select('[data-intro-line]'), { yPercent: 0, duration: 0.95, ease: 'expo.out', stagger: 0.1 }, 0.12);
  // The text, the buttons and the cue.
  timeline.to(select('[data-intro="text"]'), { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0.55);
  timeline.to(select('[data-intro="actions"]'), { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 0.75);
  timeline.to(select('[data-intro="cue"]'), { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' }, 1.05);
  // The serpent's small peek (it goes back into the foliage at the first scroll).
  timeline.to(state, { peek: 1, duration: 1.6, ease: 'sine.inOut' }, 1.4);
  return timeline;
}

/**
 * The first screen of the landing page: the eyebrow, the headline (the page's h1), one line about
 * SkillForge, the buttons and the explore cue. It sits low and to the left, so the forest and the
 * serpent keep the middle of the screen.
 *
 * cinematic: true when the 3D forest runs; the opening then plays with GSAP. false: all shows at once.
 * state: the shared story numbers. introRef: the parent gets the opening timeline here.
 * introSeen: the visitor saw the opening before; it then plays twice as fast.
 */
export default function CinematicIntro({ cinematic, state, introRef, introSeen, user }) {
  const heroRef = useRef(null);

  useGSAP(
    () => {
      if (!cinematic) return;
      const timeline = buildIntro(state, heroRef.current);
      // A return visit: the same opening, short.
      if (introSeen) timeline.timeScale(2);
      // Show the start state now (before the first paint), so the text never flashes.
      timeline.progress(0.0001).pause();
      introRef.current = timeline;
    },
    { dependencies: [cinematic], scope: heroRef },
  );

  // The main button: the role's home page after login, else the login page.
  const enter = user ? { to: homePathOf(user), label: 'Go to my home page' } : { to: '/login', label: 'Enter SkillForge' };

  return (
    <div ref={heroRef} className="pointer-events-none relative flex h-svh flex-col justify-end px-5 pb-[14svh] sm:px-8 md:pb-[12svh]">
      {/* A soft dark shade at the bottom left keeps the text easy to read over the forest. */}
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_100%,rgb(11_21_18/0.85),transparent_60%)]" />
      <div className="relative mx-auto w-full max-w-7xl">
        {/* The eyebrow. On phones only the second part shows, so it stays on one line. */}
        <p data-intro="eyebrow" className="lux-eyebrow">
          <span className="hidden sm:inline">SkillForge · </span>Company training platform
        </p>
        {/* The headline is the page's main heading. Each line sits in a mask (overflow hidden) and rises out of it. */}
        <h1 id="forest-title" className="lux-display mt-5 max-w-[15ch] text-[clamp(2.75rem,1.6rem+5.2vw,6.25rem)]">
          {HEADLINE.map((line, index) => (
            // pb/-mb: room for the letters that hang below the line, without changing the line height.
            <span key={line} className="-mb-[0.12em] block overflow-hidden pb-[0.12em]">
              <span data-intro-line="" className={cn('block', index === 1 && 'text-champagne italic')}>
                {line}
              </span>
            </span>
          ))}
        </h1>
        <p data-intro="text" className="mt-6 max-w-xl text-[clamp(1rem,0.95rem+0.3vw,1.1875rem)] leading-relaxed text-pretty text-ivory/75">
          One platform for every role in your company. Trainers build the courses, trainees follow a path with real checks, and managers see who is on track.
        </p>
        {/* The buttons. pointer-events-auto: the hero lets clicks through to the forest, but not here. */}
        {/* data-cursor-cta / data-cursor-label: the torch cursor shows a "go" sign and a label over them. */}
        <div data-intro="actions" className="pointer-events-auto mt-9 flex flex-wrap items-center gap-3">
          <Link to={enter.to} data-cursor-cta="" data-cursor-label="Enter SkillForge" className="lux-btn">
            {enter.label}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          {/* A jump to the capabilities (the same jump as the navbar link). */}
          <a
            href="#capabilities"
            onClick={(event) => {
              event.preventDefault();
              jumpToSection('capabilities');
            }}
            data-cursor-label="Explore"
            className="lux-btn-ghost"
          >
            Explore features
          </a>
        </div>
      </div>
      {/* The explore cue at the bottom right of the 1280px column (from 640px; on phones the
          control bar sits there). */}
      <div className="absolute inset-x-0 bottom-8 hidden px-5 sm:block sm:px-8">
        <p data-intro="cue" className="mx-auto flex max-w-7xl items-center justify-end gap-3 text-[0.6875rem] font-medium tracking-[0.24em] text-sage uppercase">
          Scroll to explore
          <ArrowDown className="size-3.5" aria-hidden="true" />
        </p>
      </div>
    </div>
  );
}
