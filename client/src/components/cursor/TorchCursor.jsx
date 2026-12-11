// useEffect sets up the pointer listeners; useId gives the SVG gradients unique ids; useRef holds the DOM parts.
import { useEffect, useId, useRef } from 'react';
// The arrow inside the circle over the main button.
import { ArrowRight } from 'lucide-react';
// The shared cursor values (a 3D place writes its label there; the torch reads it).
import { cursorBus } from '@/components/cursor/cursorBus';

// What counts as "can be clicked". data-cursor-label marks an area with a label of its own.
const INTERACTIVE = 'a[href], button:not(:disabled), [role="button"], summary, [data-cursor-label]';
// Form fields keep the normal system cursor: the torch hides over them.
const FORM_FIELD = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
// The main button(s): the torch shows a clear "go" sign over them.
const CTA = '[data-cursor-cta]';
// The spots around the pointer checked for a nearby button (40px away, in 8 directions).
const PROBES = [[40, 0], [-40, 0], [0, 40], [0, -40], [28, 28], [-28, 28], [28, -28], [-28, -28]];
// Check the spots around the pointer at most this often (milliseconds), not on every frame.
const PROBE_EVERY = 120;
/** true for a click on a link to another page of the app (not a jump inside this page, not a new tab). */
function leavesPage(event) {
  const link = event.target.closest?.('a[href]');
  if (!link || link.target === '_blank') return false;
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin && url.pathname !== window.location.pathname;
}

/**
 * The signature cursor of the landing page: a small, polished torch (an antique bronze handle and
 * a warm gold flame) that leans like a pointer. The pointer is at the heart of the flame. A soft,
 * faint pool of torchlight lies round it (no trail, no sparks, no particles). It reacts to what is
 * under it and near it:
 *   idle      the torch and its light;
 *   near      a button is close: the light grows a little;
 *   hover     over a link or button: the torch stands up a little and the light warms; a label can show ("Explore");
 *   cta-near  close to the main button: a thin gold circle starts to form;
 *   cta       over the main button: the circle with an arrow, the torch small at its left.
 * It is separate from the serpent of the forest: the serpent never follows or reacts to it.
 *
 * Rules: HomePage shows it only on a device with a mouse (useFinePointer). It is pointer-events-none,
 * so it never takes a click, a text selection or a link. The pointer moves only change DOM styles
 * through refs, in one requestAnimationFrame loop that sleeps when nothing moves; React never
 * re-renders on a move. The system cursor hides only after the torch has a position (class
 * torch-cursor-zone on <html>), and it comes back over form fields, on touch, when a click leaves
 * the page (so the app pages always have the normal cursor), and when the page closes. With
 * "reduce motion" the flame stands still and the looks change with no easing (the torch still
 * follows the pointer exactly, because that is the pointer itself, not an animation).
 */
export default function TorchCursor() {
  const rootRef = useRef(null);
  const labelRef = useRef(null);
  // Unique ids for the SVG gradients (two torches on one page would otherwise share them).
  const id = useId().replace(/:/g, '');

  useEffect(() => {
    const root = rootRef.current;
    const label = labelRef.current;
    const html = document.documentElement;
    // The pointer now.
    const pointer = { x: -100, y: -100 };
    // moved: the pointer moved since the last frame; dirty: the page under it changed (scroll, 3D hover).
    let moved = false;
    let dirty = false;
    let frame = 0;
    let lastProbe = 0;
    let mode = 'idle';
    let labelText = '';
    let shown = false;
    let enabled = false;

    /** The system cursor hides (true) or comes back (false). */
    function enable(on) {
      if (on === enabled) return;
      enabled = on;
      html.classList.toggle('torch-cursor-zone', on);
      if (!on) show(false);
    }

    /** The torch shows or hides (the system cursor rules stay as they are). */
    function show(on) {
      if (on === shown) return;
      shown = on;
      root.dataset.hidden = on ? 'no' : 'yes';
      cursorBus.active = on;
    }

    /** Set the look (mode) and the label. The label keeps its last text while it fades out. */
    function setMode(next, text = '') {
      if (next !== mode) {
        mode = next;
        root.dataset.mode = next;
      }
      if (text !== labelText) {
        labelText = text;
        if (text) label.textContent = text;
        root.dataset.label = text ? 'on' : 'off';
      }
    }

    /** Look at what is under the pointer (and, now and then, around it) and pick the look. */
    function inspect(time) {
      const under = document.elementFromPoint(pointer.x, pointer.y);
      // Off the page, or over a form field: the torch hides and the normal cursor shows.
      if (!under || under.closest(FORM_FIELD)) {
        show(false);
        return;
      }
      show(true);
      const hit = under.closest(INTERACTIVE);
      if (hit) {
        const text = hit.closest('[data-cursor-label]')?.dataset.cursorLabel ?? '';
        setMode(hit.closest(CTA) ? 'cta' : 'hover', text);
        return;
      }
      // Over the 3D forest: a place under the pointer gives its own label.
      if (under.tagName === 'CANVAS' && cursorBus.sceneHint) {
        setMode('hover', cursorBus.sceneHint);
        return;
      }
      // Nothing to click under the pointer. Look around it at most every PROBE_EVERY ms
      // (at once after leaving a button, so the look never stays on "hover").
      if (time - lastProbe < PROBE_EVERY && (mode === 'idle' || mode === 'near' || mode === 'cta-near')) return;
      lastProbe = time;
      let near = null;
      for (const [dx, dy] of PROBES) {
        const other = document.elementFromPoint(pointer.x + dx, pointer.y + dy)?.closest(INTERACTIVE);
        if (!other || other.closest(FORM_FIELD)) continue;
        near = other;
        // The main button wins over other buttons nearby.
        if (other.closest(CTA)) break;
      }
      setMode(near ? (near.closest(CTA) ? 'cta-near' : 'near') : 'idle');
    }

    /** One frame: put the torch on the pointer and pick the look. It then sleeps until the next move. */
    function tick(time) {
      frame = 0;
      if (!moved && !dirty) return;
      // translate3d: the torch moves on the GPU, with no page layout.
      root.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
      inspect(time);
      moved = false;
      dirty = false;
    }

    /** Ask for a frame (once). */
    function wake() {
      if (!frame) frame = window.requestAnimationFrame(tick);
    }

    /** The pointer moved. Only a mouse (or a trackpad) drives the torch. */
    function onMove(event) {
      if (event.pointerType !== 'mouse') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      // The first move gives the torch a position; only now does the system cursor hide.
      if (!enabled) enable(true);
      moved = true;
      wake();
    }

    /** A press: a touch gives the normal touch behaviour back; a mouse press dips the torch a little. */
    function onDown(event) {
      if (event.pointerType !== 'mouse') {
        enable(false);
        return;
      }
      root.dataset.press = 'yes';
    }

    /** The press ends. */
    function onUp() {
      root.dataset.press = 'no';
    }

    /** The pointer left the window: hide the torch until it comes back. */
    function onOut(event) {
      if (!event.relatedTarget) show(false);
    }

    /** The page scrolled (or a 3D place changed) under a still pointer: check the spot again. */
    function onChange() {
      if (!enabled) return;
      dirty = true;
      wake();
    }

    /** A click that opens another page: give the normal cursor back at once. */
    function onClick(event) {
      if (leavesPage(event)) enable(false);
    }

    /** The tab went to the background: hide the torch (the next move shows it again). */
    function onPageHide() {
      if (document.hidden) show(false);
    }

    cursorBus.listener = onChange;
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('scroll', onChange, { passive: true });
    document.addEventListener('visibilitychange', onPageHide);
    document.addEventListener('pointerout', onOut);
    // Capture: the check runs before a link's own click handler changes the page.
    document.addEventListener('click', onClick, true);

    // When the page closes: stop the loop, remove every listener, give the system cursor back.
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('scroll', onChange);
      document.removeEventListener('visibilitychange', onPageHide);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('click', onClick, true);
      html.classList.remove('torch-cursor-zone');
      cursorBus.active = false;
      cursorBus.listener = null;
      cursorBus.sceneHint = null;
    };
  }, []);

  // Shared timing of the eased changes (none with reduce motion).
  const ease = 'duration-200 ease-out-strong motion-reduce:transition-none';

  return (
    <>
      {/* The cursor. Its corner (0, 0) is the pointer; the parts are placed round it. Hidden until the first move. */}
      <div
        ref={rootRef}
        aria-hidden="true"
        data-mode="idle"
        data-hidden="yes"
        data-label="off"
        data-press="no"
        className="group/cursor pointer-events-none fixed top-0 left-0 z-[200] will-change-transform"
        style={{ transform: 'translate3d(-300px, -300px, 0)' }}
      >
        <div className={`transition-opacity group-data-[hidden=yes]/cursor:opacity-0 ${ease}`}>
          {/* The torchlight: a wide, faint warm pool round the flame. It grows a little near a button,
              warms over one, and fades over the main button (the gold circle takes over there). */}
          <span
            className={`absolute top-0 left-0 size-60 -translate-1/2 rounded-full bg-[radial-gradient(circle,rgb(229_212_168/0.16),rgb(198_161_91/0.07)_32%,transparent_64%)] transition-[scale,opacity] group-data-[mode=cta]/cursor:opacity-0 group-data-[mode=hover]/cursor:scale-110 group-data-[mode=near]/cursor:scale-105 ${ease}`}
          />
          {/* The glow right round the flame. */}
          <span
            className={`absolute top-0 left-0 size-9 -translate-1/2 rounded-full bg-[radial-gradient(circle,rgb(244_214_150/0.55),rgb(198_161_91/0.18)_45%,transparent_70%)] opacity-80 transition-[scale,opacity] group-data-[mode=cta]/cursor:opacity-0 group-data-[mode=hover]/cursor:scale-125 group-data-[mode=hover]/cursor:opacity-100 ${ease}`}
          />

          {/* The "go" sign of the main button: a thin gold circle (no fill, so the button text stays clear)
              and a small gold disc with a dark arrow, which shows on light and dark buttons alike.
              The torch moves small to the left. */}
          <span
            className={`absolute top-0 left-0 grid size-11 -translate-1/2 scale-50 place-items-center rounded-full border-[1.5px] border-gold-500/85 opacity-0 shadow-[0_0_16px_rgb(198_161_91/0.35)] transition-[scale,opacity] group-data-[mode=cta]/cursor:scale-100 group-data-[mode=cta]/cursor:opacity-100 group-data-[mode=cta-near]/cursor:scale-75 group-data-[mode=cta-near]/cursor:opacity-45 ${ease}`}
          >
            <span className="grid size-5 translate-x-2 place-items-center rounded-full bg-gold-500 shadow-[0_1px_3px_rgb(0_0_0/0.35)]">
              <ArrowRight className="size-3 text-pine-950" aria-hidden="true" strokeWidth={2.75} />
            </span>
          </span>

          {/* The press dip is on its own layer, so it adds to the look of the mode. */}
          <span className={`absolute top-0 left-0 transition-[scale] group-data-[press=yes]/cursor:scale-90 ${ease}`}>
            {/* The torch: 20 x 44 px. The heart of the flame (10, 10) sits on the pointer; the torch leans
                with its handle down to the right, like a pointer. Over a button it stands up a little. */}
            <svg
              viewBox="0 0 20 44"
              style={{ transformOrigin: '10px 10px' }}
              className={`absolute -top-[10px] -left-[10px] h-[44px] w-[20px] -rotate-[32deg] drop-shadow-[0_2px_3px_rgb(0_0_0/0.45)] transition-[scale,rotate,translate] group-data-[mode=cta]/cursor:-translate-x-[22px] group-data-[mode=cta]/cursor:scale-60 group-data-[mode=hover]/cursor:-rotate-[18deg] group-data-[mode=hover]/cursor:scale-110 group-data-[mode=near]/cursor:scale-105 ${ease}`}
            >
              <defs>
                {/* The flame: pale gold at the tip, champagne in the body, a deeper amber at the base. */}
                <linearGradient id={`${id}-flame`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#f6e6b8" />
                  <stop offset="0.45" stopColor="#e5c27a" />
                  <stop offset="1" stopColor="#b07a33" />
                </linearGradient>
                {/* The cup that holds the flame: polished bronze, lighter on the left. */}
                <linearGradient id={`${id}-cup`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#c9a063" />
                  <stop offset="0.55" stopColor="#8a6332" />
                  <stop offset="1" stopColor="#5a3d1d" />
                </linearGradient>
                {/* The handle: dark antique bronze with a soft light line down its left side. */}
                <linearGradient id={`${id}-handle`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#8b6a3a" />
                  <stop offset="0.35" stopColor="#5e4324" />
                  <stop offset="1" stopColor="#33240f" />
                </linearGradient>
              </defs>
              {/* The flame (outer and inner). It flickers a little from its base; the flicker pauses while the torch is hidden. */}
              <g className="torch-flicker group-data-[hidden=yes]/cursor:[animation-play-state:paused]">
                <path d="M10 1.2C12.9 5 15.4 8 15 11.6c-.4 3-2.5 4.8-5 4.8s-4.6-1.8-5-4.8C4.6 8.6 7.2 5.4 10 1.2z" fill={`url(#${id}-flame)`} />
                <path d="M10 6.6c1.5 2 2.5 3.6 2.3 5.6-.2 1.6-1.1 2.6-2.3 2.6s-2.1-1-2.3-2.6C7.5 10.4 8.6 8.7 10 6.6z" fill="#fff8e4" fillOpacity="0.92" />
              </g>
              {/* The cup, with a thin gold rim. */}
              <path d="M5.2 16.2h9.6l-1.2 4.6H6.4z" fill={`url(#${id}-cup)`} />
              <path d="M5.2 16.4h9.6" stroke="#e5d4a8" strokeOpacity="0.75" strokeWidth="0.8" strokeLinecap="round" />
              {/* The handle: it narrows toward the end, with two fine gold bands. */}
              <path d="M7 20.8h6l-1.6 21.4c-.4.9-2.4.9-2.8 0z" fill={`url(#${id}-handle)`} />
              <path d="M7.4 25.2h5.2M8.2 35.4h3.6" stroke="#c6a15b" strokeOpacity="0.7" strokeWidth="0.7" />
            </svg>
          </span>

          {/* The label ("Explore", "Enter SkillForge"): only over areas that have one. */}
          <span
            ref={labelRef}
            className={`absolute top-0 left-0 translate-x-5 translate-y-6 rounded-full border border-gold-200/25 bg-pine-950/90 px-2.5 py-1 font-sans text-[0.6875rem] font-medium tracking-[0.08em] whitespace-nowrap text-ivory opacity-0 shadow-[0_4px_14px_rgb(0_0_0/0.35)] transition-[opacity,translate] group-data-[label=on]/cursor:translate-y-5 group-data-[label=on]/cursor:opacity-100 group-data-[mode=cta]/cursor:translate-x-7 ${ease}`}
          />
        </div>
      </div>
    </>
  );
}
