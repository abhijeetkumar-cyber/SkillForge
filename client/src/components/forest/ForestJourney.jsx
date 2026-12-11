// React hooks, lazy loading and Suspense.
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
// Link opens a page; useNavigate opens a page after the fade.
import { Link, useNavigate } from 'react-router';
// GSAP and its scroll plugin.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
// Icons.
import { ArrowDown, ArrowRight } from 'lucide-react';
// Catches a 3D failure (no WebGL): the drawn forest then takes over.
import SceneErrorBoundary from '@/components/home/SceneErrorBoundary';
// The parts of the journey.
import CinematicIntro from '@/components/forest/CinematicIntro';
import FloatingFeaturePanel from '@/components/forest/FloatingFeaturePanel';
import ForestFallback from '@/components/forest/ForestFallback';
import JourneyControls from '@/components/forest/JourneyControls';
import SceneTransition from '@/components/forest/SceneTransition';
import { loadForestPreferences, saveForestPreferences } from '@/components/forest/forestPreferences';
import { createForestState } from '@/components/forest/forestState';
import { CHAPTERS, STEP, STORY_LENGTH, chapterAt, revealTime } from '@/components/forest/forestStory';
// The sections before the places (introduction, capabilities, how it works) and the navbar jumps.
import { CapabilitiesSection, IntroductionSection, JourneySection } from '@/components/landing/StorySections';
import { LANDING_JUMP_EVENT, NAV_ROOM, focusSection } from '@/components/landing/landingJump';
// The role home pages, the WebGL test and the "less motion" setting.
import { homePathOf } from '@/constants/portal';
import { hasWebGL } from '@/lib/webgl';
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
// cn joins class names.
import { cn } from '@/lib/cn';

// Register the scroll plugin with GSAP (once; it is safe to repeat).
gsap.registerPlugin(ScrollTrigger);

// The 3D forest is big: it downloads in its own file after the page text.
const ForestScene = lazy(() => import('@/components/forest/ForestScene'));

/** "low" for phones and slow devices (few cores, little memory, small screen), else "high". */
function pickQuality() {
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = navigator.deviceMemory ?? 8;
  const small = window.matchMedia('(max-width: 640px)').matches;
  return cores <= 4 || memory <= 4 || small ? 'low' : 'high';
}

/**
 * true for a very weak device (2 cores or fewer, or 2 GB of memory or less). It gets the plain
 * page with the drawn forest, because the 3D story would not run smoothly there.
 */
function isWeakDevice() {
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = navigator.deviceMemory ?? 8;
  return cores <= 2 || memory <= 2;
}

// The story times the scroll can settle on: each place, and the finale.
const SETTLE_TIMES = [...CHAPTERS.map((_, index) => revealTime(index)), STORY_LENGTH];

/**
 * The snap rule: a stop up to 30 units before a place or 10 units after it settles on the place;
 * anywhere else stays as it is (the scroll stays the visitor's, it only gets a small nudge).
 * ScrollTrigger passes a landing point projected from the scroll speed; the rule uses the real
 * position (self.progress) instead, so a fast jump never overshoots.
 */
function settleOnPlace(_projected, self) {
  const progress = self.progress;
  const time = progress * STORY_LENGTH;
  const near = SETTLE_TIMES.find((place) => time > place - 30 && time < place + 10);
  return near === undefined ? progress : near / STORY_LENGTH;
}

/**
 * Section 8, the final call: the whole forest is lit, and the visitor can start.
 * The headline is set large in the serif; one main button and one quiet link.
 */
function Finale({ user, onOverview, className }) {
  return (
    <section id="start" aria-labelledby="start-title" className={cn('flex flex-col justify-end px-5 pb-[16svh] sm:px-8', className)}>
      <div className="pointer-events-auto mx-auto w-full max-w-7xl">
        <p className="lux-eyebrow">The whole forest is lit</p>
        <h2 id="start-title" tabIndex={-1} className="lux-display mt-5 max-w-[14ch] text-[clamp(2.5rem,1.5rem+4.4vw,5.5rem)] outline-none [text-shadow:0_2px_30px_rgb(11_21_18/0.8)]">
          Your company&apos;s learning journey <span className="text-champagne italic">starts here.</span>
        </h2>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-4">
          {/* data-cursor-*: the torch cursor's "go" sign and labels on the landing page. */}
          <Link to={user ? homePathOf(user) : '/login'} data-cursor-cta="" data-cursor-label="Enter SkillForge" className="lux-btn">
            {user ? 'Go to my home page' : 'Enter SkillForge'}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <a href="#overview" onClick={onOverview} data-cursor-label="View Features" className="lux-link">
            See every role and capability
            <ArrowDown className="size-4" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

/**
 * The interactive forest of the landing page. The forest stays on screen (sticky) while the page
 * scrolls; the scroll plays the story timeline (GSAP ScrollTrigger), so the camera travels between
 * the feature places, each place lights up and the air takes its colour, and each feature's panel
 * opens and closes with its own scroll-tied transition. The serpent only shows in short cameos
 * between places (SerpentCameos). Steps in the page:
 *   the hero (1 screen), the introduction (1.1), the capabilities (1.3), how it works (1.3),
 *   one step per feature (1.6 screens each), the final call (1.4 screens).
 * The visitor stays in control: the scroll drives everything; the navbar, the capability rows
 * and the place buttons go straight to a section; skip goes to the overview.
 *
 * No WebGL, a very weak device, or "reduce motion": the drawn forest and the same sections and
 * panels in a plain page (no timeline).
 */
export default function ForestJourney({ user }) {
  const reduceMotion = usePrefersReducedMotion();
  const [webgl, setWebgl] = useState(() => hasWebGL());
  // A very weak device gets the plain page too (checked once).
  const [weak] = useState(isWeakDevice);
  const cinematic = webgl && !reduceMotion && !weak;
  const [quality] = useState(pickQuality);
  // The shared story numbers (GSAP changes them; the 3D scene reads them each frame).
  const [state] = useState(createForestState);
  const [preferences] = useState(loadForestPreferences);
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const triggerRef = useRef(null);
  const introRef = useRef(null);
  const transitionRef = useRef(null);
  const glideRef = useRef(null);
  // The place on screen (-1: the first sections or the final call).
  const [active, setActive] = useState(-1);
  // false while the forest is scrolled out of view: the 3D scene then stops drawing.
  const [onScreen, setOnScreen] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);
  // The opening: waiting (for the 3D scene), running or done.
  const [introPhase, setIntroPhase] = useState('waiting');
  // true once the story is at its very end: the control bar then leaves with the forest.
  const [finished, setFinished] = useState(false);

  // Development only: the browser tests read the story numbers and timelines here.
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__forest = { state, introRef, triggerRef };
    return () => {
      delete window.__forest;
    };
  }, [state]);

  // The story timeline, played by the scroll. Its builder uses three.js (the path curve), so it
  // downloads with the 3D code; the page text shows first.
  useEffect(() => {
    if (!cinematic) return undefined;
    let cancelled = false;
    let timeline = null;
    import('@/components/forest/forestTimeline').then(({ buildStoryTimeline }) => {
      if (cancelled) return;
      timeline = buildStoryTimeline(state);
      triggerRef.current = ScrollTrigger.create({
        trigger: sectionRef.current,
        start: 'top top',
        end: 'bottom bottom',
        animation: timeline,
        // scrub 1: the story follows the scroll with a 1 second ease, so a jerky wheel still looks smooth.
        scrub: 1,
        // After the scroll stops very near a place, settle on it. Touch screens get no snap.
        snap: ScrollTrigger.isTouch === 1 ? undefined : { snapTo: settleOnPlace, duration: { min: 0.3, max: 0.9 }, delay: 0.3, ease: 'power2.inOut' },
        onUpdate: (self) => {
          setActive(chapterAt(self.progress * STORY_LENGTH));
          setFinished(self.progress > 0.995);
        },
      });
    });
    return () => {
      cancelled = true;
      triggerRef.current?.kill();
      triggerRef.current = null;
      timeline?.kill();
    };
  }, [cinematic, state]);

  // The page's smooth CSS scrolling would fight the scroll timeline: turn it off on this page.
  useEffect(() => {
    if (!cinematic) return undefined;
    const root = document.documentElement;
    const before = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    return () => {
      root.style.scrollBehavior = before;
    };
  }, [cinematic]);

  // Stop drawing the 3D forest while it is off screen (the overview and the footer).
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !cinematic) return undefined;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(section);
    return () => observer.disconnect();
  }, [cinematic]);

  // Start the opening when the 3D forest has drawn its first frame (or after 0.6s, so a slow
  // download never holds the text back).
  useEffect(() => {
    if (!cinematic || introPhase !== 'waiting') return undefined;
    const start = () => {
      const timeline = introRef.current;
      if (!timeline) return;
      timeline.eventCallback('onComplete', () => {
        setIntroPhase('done');
        saveForestPreferences({ introSeen: true });
      });
      timeline.play();
      setIntroPhase('running');
    };
    if (sceneReady) {
      start();
      return undefined;
    }
    const timer = window.setTimeout(start, 600);
    return () => window.clearTimeout(timer);
  }, [cinematic, introPhase, sceneReady]);

  // When the page closes: stop a glide that is still running.
  useEffect(() => () => glideRef.current?.kill(), []);

  /**
   * A navbar link (landingJump.js): go to a section of the page. The 3D story takes the jump
   * (with its fade when it is far), so the story never replays at high speed.
   */
  useEffect(() => {
    if (!cinematic) return undefined;
    const onJump = (event) => {
      const { id } = event.detail;
      // Tell the navbar the jump is taken.
      event.preventDefault();
      if (id === 'overview') {
        skipJourney();
        return;
      }
      const element = document.getElementById(id);
      if (!element || !triggerRef.current) return;
      finishIntro();
      const y = element.getBoundingClientRect().top + window.scrollY - NAV_ROOM;
      const focus = () => focusSection(id);
      if (Math.abs(y - window.scrollY) > window.innerHeight * 1.5) jumpTo(y).then(focus);
      else glideTo(y, 1.2, focus);
    };
    window.addEventListener(LANDING_JUMP_EVENT, onJump);
    return () => window.removeEventListener(LANDING_JUMP_EVENT, onJump);
  });

  /** The scroll position (pixels) of a story time. */
  function scrollYFor(time) {
    const trigger = triggerRef.current;
    return trigger.start + (time / STORY_LENGTH) * (trigger.end - trigger.start);
  }

  /** The story time now. */
  function storyNow() {
    return (triggerRef.current?.progress ?? 0) * STORY_LENGTH;
  }

  /** Glide the page to a scroll position; the scroll timeline follows. */
  function glideTo(y, duration, onComplete) {
    glideRef.current?.kill();
    const scroll = { y: window.scrollY };
    glideRef.current = gsap.to(scroll, {
      y,
      duration,
      ease: 'sine.inOut',
      onUpdate: () => window.scrollTo({ top: scroll.y, behavior: 'instant' }),
      onComplete,
    });
  }

  /** A long jump: cover the forest, jump, bring the story to the new place at once, uncover. */
  async function jumpTo(y) {
    await transitionRef.current?.cover();
    window.scrollTo({ top: y, behavior: 'instant' });
    ScrollTrigger.update();
    triggerRef.current?.getTween()?.progress(1);
    await transitionRef.current?.reveal();
  }

  /** End the opening at once (the visitor jumped somewhere before it ended). */
  function finishIntro() {
    const timeline = introRef.current;
    if (timeline && timeline.progress() < 1) timeline.progress(1);
    if (cinematic && introPhase !== 'done') {
      setIntroPhase('done');
      saveForestPreferences({ introSeen: true });
    }
  }

  /** Go to one feature: glide if it is near, jump with a fade if it is far. Then put focus on its panel. */
  function goTo(index) {
    finishIntro();
    const chapter = CHAPTERS[index];
    const focusPanel = () => document.getElementById(`place-${chapter.id}-title`)?.focus({ preventScroll: true });
    if (!triggerRef.current) {
      document.getElementById(`place-${chapter.id}`)?.scrollIntoView();
      focusPanel();
      return;
    }
    const target = revealTime(index);
    if (Math.abs(target - storyNow()) > STEP.chapter * 1.2) jumpTo(scrollYFor(target)).then(focusPanel);
    else glideTo(scrollYFor(target), 1.8, focusPanel);
  }

  /** Skip the whole forest: jump to the overview under it. */
  function skipJourney(event) {
    event?.preventDefault();
    finishIntro();
    const overview = document.getElementById('overview');
    if (!overview) return;
    // 96px: room for the navbar over the heading.
    const y = overview.getBoundingClientRect().top + window.scrollY - 96;
    const focusOverview = () => document.getElementById('overview-title')?.focus({ preventScroll: true });
    if (cinematic) jumpTo(y).then(focusOverview);
    else {
      window.scrollTo({ top: y });
      focusOverview();
    }
  }

  /** The 3D scene is made: fade it in. (Development: the tests also get the camera.) */
  function sceneMade(three) {
    setSceneReady(true);
    if (import.meta.env.DEV && window.__forest) window.__forest.three = three;
  }

  /** A panel link: fade the forest out, then open the page (a new-tab click works as usual). */
  function openPage(to, event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const cover = transitionRef.current?.cover() ?? Promise.resolve();
    cover.then(() => navigate(to));
  }

  // The plain page: no WebGL, a very weak device, or the visitor asked for less motion.
  if (!cinematic) {
    return (
      <section aria-labelledby="forest-title" className="relative">
        {/* The drawn forest stays behind the whole page (sticky, with no height in the page). */}
        <div className="sticky top-0 -mb-[100svh] h-svh">
          <ForestFallback className="absolute inset-0" />
        </div>
        <div className="relative">
          <CinematicIntro cinematic={false} state={state} introRef={introRef} introSeen user={user} />
          <div className="flex flex-col gap-16 py-16">
            <IntroductionSection />
            <CapabilitiesSection onGo={goTo} />
            <JourneySection />
          </div>
          {/* The features, one under the other, on their own side on wide screens. */}
          <div className="mx-auto flex max-w-7xl flex-col gap-16 px-5 pb-16 sm:px-8">
            {CHAPTERS.map((chapter, index) => (
              <div key={chapter.id} className={cn('flex justify-center', chapter.side === 'left' ? 'lg:justify-start' : 'lg:justify-end')}>
                <FloatingFeaturePanel chapter={chapter} index={index} user={user} />
              </div>
            ))}
          </div>
          <Finale user={user} onOverview={skipJourney} className="pt-16" />
        </div>
      </section>
    );
  }

  return (
    <section ref={sectionRef} aria-labelledby="forest-title" className="relative">
      {/* The stage: the forest stays on screen while the steps scroll over it. */}
      <div className="sticky top-0 h-svh overflow-hidden [&_canvas]:touch-pan-y">
        {/* The drawn forest shows while the 3D forest downloads. */}
        <ForestFallback className="absolute inset-0" />
        <SceneErrorBoundary onError={() => setWebgl(false)}>
          <Suspense fallback={null}>
            {/* The 3D forest fades in over the drawn one once it has drawn a frame. */}
            <div className={cn('absolute inset-0 transition-opacity duration-1000 ease-out', sceneReady ? 'opacity-100' : 'opacity-0')}>
              <ForestScene state={state} quality={quality} active={onScreen} onSelect={goTo} onReady={sceneMade} />
            </div>
          </Suspense>
        </SceneErrorBoundary>
        {/* A dark edge round the picture keeps the light text easy to read. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(11_21_18/0.78))]" />
      </div>

      {/* The steps over the stage. They let clicks through to the forest, except on panels and buttons. */}
      <div className="pointer-events-none relative z-10 -mt-[100svh]">
        <SceneTransition controllerRef={transitionRef} />
        {/* The place buttons, until the story ends (the bar would otherwise ride up over the overview). */}
        {!finished && <JourneyControls active={active} onGo={goTo} onSkip={skipJourney} />}
        <CinematicIntro cinematic state={state} introRef={introRef} introSeen={preferences.introSeen} user={user} />
        {/* The sections before the places. Their heights are the story steps (forestStory.js STEP). */}
        <IntroductionSection className="h-[110svh] pt-[14svh]" />
        <CapabilitiesSection onGo={goTo} className="h-[130svh] pt-[12svh]" />
        <JourneySection className="h-[130svh] pt-[14svh]" />
        {/* One step per feature, with its own scroll-tied stage transition. */}
        {CHAPTERS.map((chapter, index) => (
          <FloatingFeaturePanel key={chapter.id} chapter={chapter} index={index} user={user} onOpen={openPage} stage />
        ))}
        <Finale user={user} onOverview={skipJourney} className="h-[140svh]" />
      </div>
    </section>
  );
}
