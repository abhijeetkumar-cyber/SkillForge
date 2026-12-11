// useRef holds the step element (the scroll trigger and the scope of the GSAP selectors).
import { useRef } from 'react';
// Link opens a page of the app without a full reload.
import { Link } from 'react-router';
// motion fades the panel in on the plain page; useReducedMotion reads "reduce motion".
import { motion, useReducedMotion } from 'motion/react';
// GSAP ties the stage transitions to the scroll; useGSAP cleans them up with the component.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
// The arrow on the open link.
import { ArrowRight } from 'lucide-react';
// The small screen picture of the feature.
import FeaturePreview from '@/components/forest/FeaturePreview';
// The acts, where the panel's link goes, and how many places there are.
import { ACTS, CHAPTERS, chapterLink } from '@/components/forest/forestStory';
// cn joins class names.
import { cn } from '@/lib/cn';

// Register the plugins with GSAP (once; it is safe to repeat).
gsap.registerPlugin(ScrollTrigger, useGSAP);

// The strong ease-out curve of the app (index.css --ease-out-strong).
const EASE_OUT = [0.23, 1, 0.32, 1];

// The plain page reveal: the panel fades in and its lines follow (fade only with "reduce motion").
const PANEL = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE_OUT, staggerChildren: 0.08, delayChildren: 0.1 } },
};
const LINE = { hidden: { opacity: 0, y: 12 }, shown: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } } };
const PANEL_STILL = { hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.4, staggerChildren: 0.05 } } };
const LINE_STILL = { hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.3 } } };

/** "01", "02" ... : the place number with two digits. */
function twoDigits(number) {
  return String(number).padStart(2, '0');
}

/**
 * The stage transition of one feature, tied to the scroll (scrub). The step is 1.6 screens tall;
 * its timeline runs from the moment the step enters at the bottom of the screen (0) to the moment
 * it leaves at the top (1). On wide screens the panel is pinned (sticky) in the middle part.
 *   0.10 - 0.42  in: the panel opens from the top down (clip-path), the headline rises out of its
 *                mask, the facts follow, the preview opens from the side of the panel;
 *   0.42 - 0.52  held: the camera shows the place in the forest (0.5 is the place's settle point);
 *   0.52 - 0.62  out: the content lifts and the panel closes from the bottom up while it is still
 *                pinned, before the camera leaves; the next feature opens on the other side later.
 * The large outline number drifts the other way through the whole step (depth parallax).
 */
function buildStage(scope, step, side) {
  const select = gsap.utils.selector(scope);
  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: step, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
  });
  // Everything starts closed or low (set at time 0, so scrolling back up closes it again).
  timeline.fromTo(select('[data-stage="panel"]'), { clipPath: 'inset(0% 0% 100% 0% round 16px)' }, { clipPath: 'inset(0% 0% 0% 0% round 16px)', duration: 0.24, ease: 'power2.out' }, 0.1);
  timeline.fromTo(select('[data-stage="head"]'), { yPercent: 105 }, { yPercent: 0, duration: 0.22, ease: 'power3.out' }, 0.12);
  timeline.fromTo(select('[data-stage="line"]'), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.16, stagger: 0.025, ease: 'power2.out' }, 0.15);
  timeline.fromTo(
    select('[data-stage="preview"]'),
    { clipPath: side === 'left' ? 'inset(0% 100% 0% 0% round 12px)' : 'inset(0% 0% 0% 100% round 12px)' },
    { clipPath: 'inset(0% 0% 0% 0% round 12px)', duration: 0.2, ease: 'power2.out' },
    0.22,
  );
  // Out: the content lifts a little and fades, then the panel closes from the bottom.
  timeline.to(select('[data-stage="content"]'), { y: -36, autoAlpha: 0, duration: 0.08, ease: 'power2.in' }, 0.52);
  timeline.to(select('[data-stage="panel"]'), { clipPath: 'inset(0% 0% 100% 0% round 16px)', duration: 0.07, ease: 'power2.inOut' }, 0.55);
  // The outline number: from low to high through the whole step, slower than the page (depth).
  // It sits by the panel's lower corner, so it never drifts up under the navbar.
  timeline.fromTo(select('[data-stage="number"]'), { yPercent: 35, autoAlpha: 0 }, { yPercent: 0, autoAlpha: 1, duration: 0.5 }, 0);
  timeline.to(select('[data-stage="number"]'), { yPercent: -35, autoAlpha: 0, duration: 0.12 }, 0.5);
  // The timeline is exactly 1 long, so the times above are parts of the step (ScrollTrigger spreads
  // the whole timeline over the scroll; a shorter timeline would move every part later).
  timeline.set({}, {}, 1);
  return timeline;
}

/**
 * The information of one feature, set like a page of a magazine: the act (on the first place of
 * each act), the number and name, the serif headline, the text, three facts on hairlines, a small
 * picture of the real screen, and a link that opens the real page.
 *
 * stage: true in the 3D story. The panel then has its own step (1.6 screens): pinned on its side on
 *        wide screens (chapter.side), with the scroll-tied transitions of buildStage. false: a plain
 *        panel that fades in (the plain page: reduce motion, no WebGL, a weak device).
 * chapter: the place (forestStory.js). index: its number from 0. user: the logged-in user or null.
 * onOpen(to, event): optional; the forest uses it to fade out before it opens the page.
 */
export default function FloatingFeaturePanel({ chapter, index, user, onOpen, stage = false, className }) {
  const stepRef = useRef(null);
  const still = useReducedMotion();
  const line = still ? LINE_STILL : LINE;
  const link = chapterLink(chapter, user);
  const titleId = `place-${chapter.id}-title`;
  const act = ACTS[chapter.act];
  // true for the first place of an act: the panel then also names the act (a section of the page).
  const opensAct = index === 0 || CHAPTERS[index - 1].act !== chapter.act;
  const left = chapter.side === 'left';

  // The scroll-tied stage (only in the 3D story).
  useGSAP(
    () => {
      if (!stage) return;
      buildStage(stepRef.current, stepRef.current, chapter.side);
    },
    { dependencies: [stage], scope: stepRef },
  );

  // The panel content. In the stage, GSAP moves the parts marked with data-stage; on the plain
  // page, Motion fades the lines in (the props below are ignored by plain elements in the stage).
  const Line = stage ? 'p' : motion.p;
  const lineProps = stage ? { 'data-stage': 'line' } : { variants: line };
  const content = (
    <div data-stage="content">
      {/* The act: the section of the page this place opens. */}
      {opensAct && (
        <Line {...lineProps} id={`act-${chapter.act}`} className="lux-eyebrow mb-6 border-b border-ivory/10 pb-4">
          {act.number} · {act.name}
        </Line>
      )}
      {/* The place number and name. */}
      <Line {...lineProps} className="flex items-baseline gap-3 text-[0.8125rem] text-sage">
        <span className="font-serif text-champagne tabular-nums">
          {twoDigits(index + 1)} <span className="text-ivory/30">/ {twoDigits(CHAPTERS.length)}</span>
        </span>
        <span className="tracking-[0.04em]">{chapter.name}</span>
      </Line>
      {/* The headline in its mask. tabIndex -1: the controls can move focus here. */}
      <div className="mt-4 overflow-hidden pb-[0.1em]">
        {stage ? (
          <h2 data-stage="head" id={titleId} tabIndex={-1} className="text-[clamp(1.75rem,1.4rem+1.3vw,2.5rem)] leading-[1.08] text-balance outline-none">
            {chapter.headline}
          </h2>
        ) : (
          <motion.h2 variants={line} id={titleId} tabIndex={-1} className="text-[clamp(1.75rem,1.4rem+1.3vw,2.5rem)] leading-[1.08] text-balance outline-none">
            {chapter.headline}
          </motion.h2>
        )}
      </div>
      <Line {...lineProps} className="mt-4 text-[0.9375rem] leading-relaxed text-pretty text-ivory/75">
        {chapter.text}
      </Line>
      {/* The facts of this feature, on hairlines with a small champagne mark. */}
      <ul {...(stage ? { 'data-stage': 'line' } : {})} className="mt-5 border-t border-ivory/10" aria-label={`${chapter.name} features`}>
        {chapter.points.map((point) => (
          <li key={point} className="flex items-baseline gap-3 border-b border-ivory/10 py-2.5 text-sm text-ivory/85">
            <span aria-hidden="true" className="size-1 shrink-0 translate-y-[-2px] rotate-45 bg-champagne" />
            {point}
          </li>
        ))}
      </ul>
      {/* The picture of the real screen. In the stage it opens from the panel's side. */}
      <div {...(stage ? { 'data-stage': 'preview' } : {})} className={cn('mt-5', stage && 'max-sm:hidden')}>
        <FeaturePreview id={chapter.id} />
      </div>
      {/* The link to the real page ("Continue" is the label of the torch cursor over it). */}
      <Line {...lineProps} className="mt-6">
        <Link to={link.to} onClick={onOpen ? (event) => onOpen(link.to, event) : undefined} data-cursor-label="Continue" className="lux-link">
          {link.label}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Line>
    </div>
  );

  // The plain page: a panel that fades in when it scrolls into view.
  if (!stage) {
    return (
      <motion.article
        id={`place-${chapter.id}`}
        aria-labelledby={titleId}
        initial="hidden"
        whileInView="shown"
        viewport={{ amount: 0.3 }}
        variants={still ? PANEL_STILL : PANEL}
        className={cn('lux-panel pointer-events-auto w-full max-w-[30rem] scroll-mt-24 p-6 sm:p-8', className)}
      >
        {content}
      </motion.article>
    );
  }

  // The 3D story: the panel's own step. Phones: the panel scrolls up under the lit place.
  // Wide screens: the panel is pinned on its side while the camera shows the place on the other side.
  return (
    <div ref={stepRef} className={cn('relative h-[160svh]', className)}>
      <div className={cn('mx-auto flex max-w-7xl flex-col px-5 pt-[70svh] sm:px-8 lg:sticky lg:top-0 lg:h-svh lg:justify-center lg:pt-0', left ? 'lg:items-start' : 'lg:items-end')}>
        <div className="relative w-full max-w-[30rem]">
          {/* The large outline number behind the panel (decoration: the panel says the number). */}
          <span
            data-stage="number"
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute -bottom-16 font-serif text-[clamp(7rem,4rem+10vw,15rem)] leading-none text-transparent opacity-0 [-webkit-text-stroke:1px_rgb(242_239_230/0.16)] max-lg:hidden',
              left ? '-right-40' : '-left-40',
            )}
          >
            {twoDigits(index + 1)}
          </span>
          <article id={`place-${chapter.id}`} aria-labelledby={titleId} data-stage="panel" className="lux-panel pointer-events-auto relative w-full scroll-mt-24 p-6 sm:p-8">
            {content}
          </article>
        </div>
      </div>
    </div>
  );
}
