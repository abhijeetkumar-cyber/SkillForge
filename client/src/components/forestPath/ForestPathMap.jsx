// React hooks: refs for the drawing, state for the snake, memo for the layout and the snake's loop.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
// Link opens a course page without a reload.
import { Link } from 'react-router';
// GSAP moves the snake (its ticker and the eat-and-walk timeline); useGSAP cleans the animation up with the component.
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
// Icons.
import { CalendarClock, Check, Hourglass, Lock, MapPin } from 'lucide-react';
// The drawn parts and the layout maths.
import { Apple, CheckpointStone, Fireflies, GoalFlag, LeafBurst, PATH_COLORS, StartSign, Trail, Tree, UnlockRipple } from '@/components/forestPath/ForestScenery';
import { layoutPath, pointAt } from '@/components/forestPath/forestPathLayout';
// The scroll entrance of each course card.
import Reveal from '@/components/grove/Reveal';
// UI kit parts.
import { Badge, ProgressBar } from '@/components/ui';
// The "reduce motion" setting of the system.
import usePrefersReducedMotion from '@/hooks/usePrefersReducedMotion';
// cn joins class names; formatDate writes a date.
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';

gsap.registerPlugin(useGSAP);

// The words and badge style of each course state (awaiting: handed in, waiting for the trainer's review).
const STATE_LOOKS = {
  completed: { label: 'Completed', variant: 'success' },
  current: { label: 'You are here', variant: 'brand' },
  awaiting: { label: 'Awaiting assessment', variant: 'success' },
  open: { label: 'Upcoming', variant: 'neutral' },
  locked: { label: 'Locked', variant: 'neutral' },
};
// The look of each card: a gold edge when completed, an emerald edge and glow for the current course.
const CARD_LOOKS = {
  completed: 'border-gold-500/45',
  current: 'border-forest-700 shadow-[0_0_0_3px_color-mix(in_oklab,var(--sf-brand-light)_35%,transparent),0_24px_44px_-24px_rgb(0_0_0/0.85)]',
  awaiting: 'border-gold-500/60',
  open: 'border-white/70',
  locked: 'border-white/20 bg-ivory-50/80',
};
// The space between two body parts of the snake, along its way.
const SEGMENT_GAP = 15;
// The snake always has this many body parts, plus one for each completed course.
const BASE_SEGMENTS = 3;
// How far ahead of the checkpoint the apple lies on the trail.
const APPLE_AHEAD = 34;
// The snake's travelling speed while it explores (pixels a second).
const ROAM_SPEED = 30;
// The height of the box kept clear round a card (the cards are about this tall), and the extra margin.
const CARD_HEIGHT = 150;
const CARD_MARGIN = 22;

/** The width of an element, kept up to date (null before the first measure). */
function useElementWidth(ref) {
  const [width, setWidth] = useState(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    setWidth(element.clientWidth);
    // ResizeObserver tells us when the box changes size (window resize, sidebar open).
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/** What the trainee saw last time (completed count and snake place), from localStorage. */
function readSeen(storageKey) {
  try {
    return JSON.parse(window.localStorage.getItem(`skillforge.pathSeen.${storageKey}`) ?? 'null');
  } catch {
    return null;
  }
}

/** Remember what the trainee saw, so the next visit animates only new progress. */
function writeSeen(storageKey, value) {
  window.localStorage.setItem(`skillforge.pathSeen.${storageKey}`, JSON.stringify(value));
}

/**
 * One path item with its progress fields in one place. The path service keeps the progress, the due
 * date, the overdue flag and the review wait on item.enrollment; older callers put them on the item.
 */
function withProgress(item) {
  const enrollment = item.enrollment ?? {};
  return {
    ...item,
    progressPercent: item.progressPercent ?? enrollment.progressPercent ?? 0,
    dueDate: item.dueDate ?? enrollment.dueDate ?? null,
    isOverdue: item.isOverdue ?? enrollment.isOverdue ?? false,
    awaitingReview: item.awaitingReview ?? enrollment.awaitingReview ?? false,
  };
}

/** The state a card and its stone show: a course that is handed in and waits for review is "awaiting". */
function lookOf(item) {
  if (item.state !== 'completed' && item.awaitingReview) return 'awaiting';
  return item.state;
}

/** A point on a cubic Bézier curve at t (0 to 1). */
function bezier(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/**
 * The snake's exploring loop (4.47): down the trail from just after the course before to the current
 * course (where it rests by the apple), then off the trail into the trees and back up through the forest
 * to where it joined the trail. The loop stays clear of every card and inside the drawing; when no clear
 * loop fits, the result is null and the snake only rests at its course (the original behaviour).
 * Returns { points: [{ x, y, length }], total, rest } (rest: the loop length where the snake rests).
 */
function exploreLoop(layout, headIndex) {
  const { checkpoints, stops, wide, width, height } = layout;
  if (!checkpoints.length) return null;
  // The rest place: just before the current course (or near the goal when every course is completed).
  const restLength = headIndex >= 0 ? stops[headIndex] - 6 : layout.totalLength - 30;
  // Where the loop joins the trail: a little after the course before (or after the start).
  const before = headIndex >= 0 ? headIndex - 1 : checkpoints.length - 1;
  const joinLength = before >= 0 ? stops[before] + 26 : 20;
  if (restLength - joinLength < 70) return null;
  // The side the loop goes to: the side of the current course's card (free above that card), the far
  // side of the last card near the goal, and always the left on narrow screens (the cards are on the right).
  const reference = checkpoints[headIndex >= 0 ? headIndex : checkpoints.length - 1];
  const cardSide = reference.side === 'left' ? -1 : 1;
  const sign = !wide ? -1 : headIndex >= 0 ? cardSide : -cardSide;
  // The boxes the loop keeps clear of: each card with a margin.
  const cards = checkpoints.map((point) => ({ left: point.card.left - CARD_MARGIN, right: point.card.left + point.card.width + CARD_MARGIN, top: point.card.top - CARD_MARGIN, bottom: point.card.top + CARD_HEIGHT + CARD_MARGIN }));
  const rest = pointAt(layout, restLength);
  const join = pointAt(layout, joinLength);
  const rise = rest.y - join.y;
  // The trail part of the loop, measured every 6 pixels.
  const trailPart = [];
  for (let along = joinLength; along < restLength; along += 6) trailPart.push(pointAt(layout, along));
  trailPart.push(rest);
  // Try wide loops first, then narrower and steeper ones, until one is clear of the cards.
  const reach = wide ? width * 0.22 : 32;
  for (const spread of [1, 0.8, 0.6, 0.45, 0.3]) {
    for (const climb of [0.7, 1, 1.3]) {
      const c1 = { x: rest.x + sign * reach * spread * 0.35, y: rest.y - rise * 0.45 * climb };
      const c2 = { x: join.x + sign * reach * spread, y: join.y + rise * 0.35 };
      const forestPart = Array.from({ length: 40 }, (_, index) => bezier(rest, c1, c2, join, (index + 1) / 40));
      // Only the forest part needs the check (the trail part is the trail itself).
      const clear = forestPart.every((point) => point.x > 14 && point.x < width - 14 && point.y > 10 && point.y < height - 10
        && !cards.some((box) => point.x > box.left && point.x < box.right && point.y > box.top && point.y < box.bottom));
      if (!clear) continue;
      // Join both parts and measure the length up to each point.
      const points = [];
      let total = 0;
      let restAt = 0;
      [...trailPart, ...forestPart].forEach((point, index, all) => {
        if (index > 0) total += Math.hypot(point.x - all[index - 1].x, point.y - all[index - 1].y);
        points.push({ x: point.x, y: point.y, length: total });
        if (index === trailPart.length - 1) restAt = total;
      });
      // The last point is the join place again, so the loop closes on itself.
      return { points, total, rest: restAt, forest: forestPart };
    }
  }
  return null;
}

/** The point and direction at a length along the closed loop (the length wraps round the loop). */
function loopAt(loop, length) {
  const target = ((length % loop.total) + loop.total) % loop.total;
  const { points } = loop;
  // Binary search: the first point at or after the length.
  let low = 1;
  let high = points.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (points[mid].length < target) low = mid + 1;
    else high = mid;
  }
  const b = points[low];
  const a = points[low - 1];
  const t = (target - a.length) / (b.length - a.length || 1);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** One course card beside its checkpoint. Locked courses list what opens them. */
function CourseCard({ item, style }) {
  const look = lookOf(item);
  const isLocked = item.state === 'locked';
  return (
    <Reveal
      as="li"
      style={style}
      className={cn('absolute rounded-2xl border bg-ivory-50 p-4 shadow-[0_24px_44px_-26px_rgb(0_0_0/0.85)]', !isLocked && 'card-lift', CARD_LOOKS[look])}
      data-checkpoint={item.position}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-[0.6875rem] font-semibold tracking-[0.18em] text-gold-700 uppercase">Course {item.position}</span>
        <Badge variant={STATE_LOOKS[look].variant}>{STATE_LOOKS[look].label}</Badge>
      </div>
      <h3 className={cn('mt-1.5 text-lg leading-snug', isLocked && 'text-slate-600')}>
        {isLocked ? (
          item.course.title
        ) : (
          // The link covers the card (the "after" box), so the whole card can be clicked.
          <Link to={`/courses/${item.course.id}`} className="rounded after:absolute after:inset-0 after:rounded-2xl after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
            {item.course.title}
          </Link>
        )}
      </h3>
      {isLocked ? (
        <p className="mt-1.5 flex items-start gap-1.5 text-sm text-slate-600">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>Opens after you complete {item.lockedBy.map((course) => `“${course.title}”`).join(' and ')}.</span>
        </p>
      ) : item.state === 'completed' ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-sm text-gold-700">
          <Check className="size-4" aria-hidden="true" /> Finished
        </p>
      ) : (
        <ProgressBar className="mt-3" size="sm" value={item.progressPercent} label={item.awaitingReview ? 'Waiting for your trainer' : `${item.progressPercent}% done`} variant={item.awaitingReview ? 'success' : 'brand'} />
      )}
      {/* The due date of an open course; red when it has passed. */}
      {item.dueDate && item.state !== 'completed' && (
        <p className={cn('mt-2 flex items-center gap-1.5 text-xs', item.isOverdue ? 'font-medium text-red-700' : 'text-slate-600')}>
          {item.awaitingReview ? <Hourglass className="size-3.5" aria-hidden="true" /> : <CalendarClock className="size-3.5" aria-hidden="true" />}
          {item.isOverdue ? 'Overdue: was due' : 'Due'} {formatDate(item.dueDate)}
        </p>
      )}
    </Reveal>
  );
}

/**
 * The trainee's learning path as a forest trail from the top of the page to the bottom.
 * Course 1 is at the top. Each course is a numbered checkpoint stone with its card; the snake waits at
 * the current course with a golden apple in front of it.
 *
 * When a course was completed since the last visit (the service saved it; storageKey remembers what the
 * trainee saw), the snake eats the apple (a burst of leaves), grows by one part, the gold trail grows over
 * the completed course, and the snake walks down to the next course, which opens with a gold ripple.
 * onCelebrate({ completed, next }) runs once at the start, so the page can show the message.
 *
 * Since 4.47 the snake also explores while the trainee looks at the path: it rests by the apple, slithers
 * off into the trees, comes back up through the forest, joins the trail and slithers down to its course
 * again, stopping now and then to look round. It moves only while the path is on screen. It never
 * covers a card, and it is decoration only: its place comes from the saved progress.
 * With "reduce motion" the snake rests at its course and the page shows the end state at once.
 *
 * items: the path items of the service ({ position, state, course, lockedBy, progressPercent, dueDate, ... }).
 */
export default function ForestPathMap({ items: pathItems, storageKey, onCelebrate, className }) {
  // The items with their progress fields read from the enrollment.
  const items = useMemo(() => pathItems.map(withProgress), [pathItems]);
  const wrapRef = useRef(null);
  const width = useElementWidth(wrapRef);
  const reduceMotion = usePrefersReducedMotion();
  const layout = useMemo(() => (width ? layoutPath(items.length, width) : null), [items.length, width]);

  // Where the snake goes: the current course, or the goal when every course is completed.
  const completedCount = items.filter((item) => item.state === 'completed').length;
  const headIndex = items.findIndex((item) => item.state === 'current');
  // The completed courses at the top of the path: the gold trail reaches the last of them.
  const leading = items.findIndex((item) => item.state !== 'completed');
  const doneCount = leading === -1 ? items.length : leading;
  // The trail length of the snake's head at a checkpoint index (-1: the goal).
  const headLengthOf = (index) => (index >= 0 && layout ? layout.stops[index] - 6 : (layout?.totalLength ?? 0) - 30);
  /** The trail length the gold reaches when "count" courses at the top are completed (the goal when all are). */
  const goldOf = (count) => {
    if (!layout || count <= 0) return 0;
    if (count >= items.length) return layout.totalLength;
    return layout.stops[count - 1];
  };
  const currentLength = layout ? (headIndex >= 0 ? layout.stops[headIndex] : layout.totalLength) : 0;

  // What the trainee saw last time, read once.
  const [seen] = useState(() => readSeen(storageKey));
  // Play the eat-and-walk scene when more courses are completed than last time, and the old place is known.
  const celebrate = Boolean(seen && typeof seen.completed === 'number' && completedCount > seen.completed && seen.head !== headIndex);
  // The snake's body parts, the eaten apple, and the end of the scene.
  const [segments, setSegments] = useState(BASE_SEGMENTS + (celebrate ? seen.completed : completedCount));
  const [arrived, setArrived] = useState(!celebrate);
  // The gold at the start of the scene (what the trainee saw), and the gold now.
  const goldStart = celebrate ? goldOf(Math.min(seen.completed, doneCount)) : goldOf(doneCount);
  const goldNow = goldOf(doneCount);

  // The exploring loop of the snake round its current course (null: it only rests).
  const loop = useMemo(() => (layout ? exploreLoop(layout, headIndex) : null), [layout, headIndex]);
  // The trees the loop passes: drawn again over the snake, so it slips behind their crowns.
  const canopy = useMemo(() => {
    if (!layout || !loop) return [];
    return layout.trees.filter((tree) => loop.forest.some((point) => Math.hypot(point.x - tree.x, point.y - (tree.y - tree.size * 0.4)) < tree.size * 0.55 + 8)
      && layout.checkpoints.every((point) => Math.hypot(point.x - tree.x, point.y - tree.y) > 60));
  }, [layout, loop]);
  // Fireflies: a few gold lights on free ground beside trees (the same places on every visit).
  const fireflies = useMemo(() => {
    if (!layout) return [];
    return layout.trees.filter((_, index) => index % 4 === 1).slice(0, 16).map((tree, index) => ({
      x: tree.x + (index % 2 ? 14 : -14),
      y: tree.y - tree.size * 0.9,
      dx: ((index * 37) % 30) - 15,
      dy: -10 - ((index * 13) % 14),
      delay: -((index * 7) % 50) / 10,
      duration: 3.5 + (index % 4) * 0.8,
    }));
  }, [layout]);

  // The live snake state the animation changes on every frame (no React render per frame).
  //   head: trail length of the head (the scene). roam: loop length of the head while it explores.
  //   phase: the clock of the body wave. moving: walking (a larger wave). exploring: on its loop.
  //   speed, mode, timer, look: the explorer's mood (move or pause), and the turn of its head.
  const motionRef = useRef({ head: 0, phase: 0, moving: false, exploring: false, roam: 0, speed: 0, mode: 'pause', timer: 2.5, look: 0, lookClock: 0 });
  const segmentRefs = useRef([]);
  const headRef = useRef(null);
  const goldRef = useRef(null);
  // true while the path is on screen (the snake moves only then).
  const onScreenRef = useRef(true);

  /** Put every snake part on its way (the trail, or the loop while it explores), with a gentle side-to-side wave. */
  function placeSnake() {
    if (!layout || !headRef.current) return;
    const state = motionRef.current;
    const exploring = state.exploring && loop;
    // The wave: small while resting, larger while walking. None with reduce motion.
    const amplitude = reduceMotion ? 0 : state.moving ? 5 : 1.6;
    const place = (element, along, index, turn = 0) => {
      const point = exploring ? loopAt(loop, along) : pointAt(layout, along);
      const wave = Math.sin(state.phase - index * 0.75) * amplitude;
      // Move sideways to the way (perpendicular to its direction).
      const x = point.x - Math.sin(point.angle) * wave;
      const y = point.y + Math.cos(point.angle) * wave;
      element.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(((point.angle + turn) * 180) / Math.PI).toFixed(1)})`);
    };
    const head = exploring ? state.roam : state.head;
    place(headRef.current, head, 0, state.look);
    segmentRefs.current.forEach((element, index) => element && place(element, head - (index + 1) * SEGMENT_GAP, index + 1));
  }

  // Start position: the old place for the scene, else the current place. Recomputed when the layout changes.
  useLayoutEffect(() => {
    if (!layout) return;
    const state = motionRef.current;
    if (!celebrate || arrived) {
      state.head = headLengthOf(headIndex);
      // The explorer starts at its rest place by the apple, with a short pause.
      if (loop && !state.exploring) {
        state.roam = loop.rest;
        state.mode = 'pause';
        state.timer = 2.5;
        state.speed = 0;
      }
      state.exploring = Boolean(loop) && !reduceMotion;
    } else if (state.head === 0) state.head = headLengthOf(seen.head);
    placeSnake();
    // placeSnake reads refs; the layout, the segments, the arrival and the loop are what change the drawing.
  }, [layout, segments, arrived, loop, reduceMotion]);

  // Remember the new state once the trainee has seen it (at once without a scene, else after it).
  useEffect(() => {
    if (arrived) writeSeen(storageKey, { completed: completedCount, head: headIndex });
  }, [arrived, storageKey, completedCount, headIndex]);

  // The scene message: which course was completed and which one opens now. Sent once.
  const celebratedRef = useRef(false);
  useEffect(() => {
    if (!celebrate || celebratedRef.current) return;
    celebratedRef.current = true;
    const completed = items[seen.head] ?? items.filter((item) => item.state === 'completed').at(-1);
    onCelebrate?.({ completed: completed?.course ?? null, next: items[headIndex]?.course ?? null });
  }, [celebrate, items, seen, headIndex, onCelebrate]);

  // The snake moves only while the path is on screen.
  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      onScreenRef.current = entry.isIntersecting;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The animation: the wave and the explorer on GSAP's clock, and the eat-and-walk scene once.
  useGSAP(
    () => {
      if (!layout) return undefined;
      const state = motionRef.current;
      // Every frame: the body wave, and the explorer's next step (GSAP's ticker stops when the tab is hidden).
      const tick = (_, deltaMs) => {
        if (!onScreenRef.current) return;
        // A long frame (after a pause) must not make the snake jump.
        const step = Math.min(deltaMs, 100) / 1000;
        if (state.exploring && loop) {
          state.timer -= step;
          const before = ((state.roam % loop.total) + loop.total) % loop.total;
          // The mood: travel, or a pause to look round. It also stops when it reaches its course again.
          if (state.timer <= 0) {
            if (state.mode === 'move') {
              state.mode = 'pause';
              state.timer = 1.4 + Math.random() * 1.2;
            } else {
              state.mode = 'move';
              state.timer = 5 + Math.random() * 5;
            }
            state.lookClock = 0;
          }
          // The speed eases up and down (no sudden starts or stops).
          const target = state.mode === 'move' ? ROAM_SPEED : 0;
          state.speed += (target - state.speed) * Math.min(1, step * 2.2);
          state.roam += state.speed * step;
          const after = ((state.roam % loop.total) + loop.total) % loop.total;
          // Back at the apple: rest a little longer there, as if it guards its course.
          if (state.mode === 'move' && before < loop.rest && after >= loop.rest) {
            state.mode = 'pause';
            state.timer = 2.5 + Math.random() * 1.5;
            state.lookClock = 0;
          }
          state.moving = state.speed > ROAM_SPEED * 0.4;
          // While it rests, the head turns to one side and then the other.
          state.lookClock += step;
          const lookTarget = state.mode === 'pause' ? Math.sin(state.lookClock * 2.4) * 0.45 : 0;
          state.look += (lookTarget - state.look) * Math.min(1, step * 5);
        }
        state.phase += state.moving ? 0.28 : 0.06;
        placeSnake();
      };
      if (!reduceMotion) gsap.ticker.add(tick);

      if (celebrate && !arrived) {
        if (reduceMotion) {
          // No motion: grow and jump to the new place at once.
          setSegments(BASE_SEGMENTS + completedCount);
          setArrived(true);
        } else {
          const gold = { length: goldStart };
          const paths = goldRef.current ? [...goldRef.current.querySelectorAll('path')] : [];
          const drawGold = () => paths.forEach((path) => path.setAttribute('stroke-dasharray', `${gold.length} ${layout.totalLength + 10}`));
          drawGold();
          const timeline = gsap.timeline({ delay: 0.5 });
          // 1. Crawl forward to the apple and eat it: the snake grows by one part, the gold covers the course.
          timeline.to(state, { head: headLengthOf(seen.head) + APPLE_AHEAD, duration: 0.7, ease: 'power1.inOut', onStart: () => { state.moving = true; } });
          timeline.call(() => setSegments(BASE_SEGMENTS + completedCount));
          timeline.to(gold, { length: goldNow, duration: 1.2, ease: 'power2.inOut', onUpdate: drawGold }, '<');
          // 2. A short pause, then walk down the trail to the course that is open now.
          timeline.to(state, { head: headLengthOf(headIndex), duration: Math.min(3, 1.2 + Math.abs(headIndex - seen.head) * 0.4), ease: 'power2.inOut' }, '+=0.35');
          timeline.call(() => {
            state.moving = false;
            setArrived(true);
          });
        }
      }
      return () => gsap.ticker.remove(tick);
    },
    // Re-run when the layout, the loop or the motion setting changes; the scene runs only before arrival.
    { dependencies: [layout, loop, reduceMotion], scope: wrapRef },
  );

  // The apple: in front of the old place until it is eaten, then in front of the current course.
  const appleIndex = celebrate && !arrived ? seen.head : headIndex;
  const appleEaten = celebrate && !arrived && segments > BASE_SEGMENTS + seen.completed;
  const applePoint = layout && appleIndex >= 0 ? pointAt(layout, layout.stops[appleIndex] + APPLE_AHEAD) : null;
  // The gold ripple at the course that opened (after the scene).
  const ripplePoint = celebrate && arrived && layout && headIndex >= 0 ? layout.checkpoints[headIndex] : null;

  // The snake drawing: body parts from the tail to the head, so the head is drawn on top.
  const snake = (
    <g>
      {Array.from({ length: segments }, (_, index) => segments - 1 - index).map((index) => (
        <g key={index} ref={(element) => { segmentRefs.current[index] = element; }}>
          {/* Emerald parts with a champagne gold stripe on every fourth part. */}
          <circle r={Math.max(6, 11 - index * 0.35)} fill={index % 4 === 2 ? PATH_COLORS.gold : index % 2 === 0 ? PATH_COLORS.emerald : PATH_COLORS.emeraldLight} stroke={PATH_COLORS.outline} strokeWidth="1.8" />
        </g>
      ))}
      <g ref={headRef}>
        <ellipse rx="15" ry="12" fill={PATH_COLORS.emeraldLight} stroke={PATH_COLORS.outline} strokeWidth="1.8" />
        {/* Two eyes looking along the way, and a small tongue. */}
        <circle cx="6" cy="-5" r="3.2" fill={PATH_COLORS.ivory} stroke={PATH_COLORS.outline} strokeWidth="1" />
        <circle cx="6" cy="5" r="3.2" fill={PATH_COLORS.ivory} stroke={PATH_COLORS.outline} strokeWidth="1" />
        <circle cx="7" cy="-5" r="1.4" fill={PATH_COLORS.outline} />
        <circle cx="7" cy="5" r="1.4" fill={PATH_COLORS.outline} />
        <path d="M 15 0 L 21 0 M 21 0 L 24 -2.5 M 21 0 L 24 2.5" stroke="#b5563f" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </g>
  );

  return (
    <div ref={wrapRef} className={cn('relative w-full', className)}>
      {layout && (
        <div className="relative" style={{ height: layout.height }}>
          {/* The forest drawing. aria-hidden: the course list below tells the same story in words. */}
          <svg width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} className="absolute inset-0 overflow-visible" aria-hidden="true" focusable="false">
            {layout.trees.map((tree) => (
              <Tree key={`${tree.x}-${tree.y}`} {...tree} />
            ))}
            <Trail d={layout.d} gold={celebrate && !arrived ? goldStart : goldNow} current={currentLength} total={layout.totalLength} goldRef={goldRef} />
            <StartSign x={layout.start.x} y={layout.start.y - 6} />
            <GoalFlag x={layout.goal.x} y={layout.goal.y} reached={headIndex === -1 && items.length > 0} />
            {layout.checkpoints.map((point, index) => (
              <CheckpointStone key={items[index].course.id} x={point.x} y={point.y} number={index + 1} state={items[index].state} awaiting={items[index].awaitingReview} />
            ))}
            {ripplePoint && <UnlockRipple x={ripplePoint.x} y={ripplePoint.y} />}
            {/* The apple, or the burst of leaves where it was eaten. */}
            {applePoint && !appleEaten && <Apple x={applePoint.x} y={applePoint.y} />}
            {applePoint && appleEaten && <LeafBurst x={applePoint.x} y={applePoint.y} />}
            {snake}
            {/* The trees on the snake's loop, again: their crowns cover it as it passes behind them. */}
            {canopy.map((tree) => (
              <Tree key={`canopy-${tree.x}-${tree.y}`} {...tree} />
            ))}
            {!reduceMotion && <Fireflies points={fireflies} />}
          </svg>

          {/* The courses in path order, top to bottom: the meaning of the drawing, for everyone. */}
          <ol aria-label="Your courses, from the first at the top to the last at the bottom" className="absolute inset-0">
            {items.map((item, index) => {
              const point = layout.checkpoints[index];
              return <CourseCard key={item.course.id} item={item} style={{ left: point.card.left, top: point.card.top, width: point.card.width }} />;
            })}
          </ol>

          {/* The goal sign under the trail. */}
          <p className="absolute flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-gold-500/40 bg-forest-900 px-3 py-1 text-sm font-medium text-gold-200 shadow-[0_8px_20px_-10px_rgb(0_0_0/0.8)]" style={{ left: layout.goal.x, top: layout.goal.y + 30 }}>
            <MapPin className="size-4" aria-hidden="true" />
            {headIndex === -1 && items.length > 0 ? 'Path complete' : 'Goal'}
          </p>
        </div>
      )}
    </div>
  );
}
