// The icon of the skip button.
import { SkipForward } from 'lucide-react';
// The places.
import { CHAPTERS } from '@/components/forest/forestStory';
// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * The quiet navigation of the forest, at the bottom of the screen while the forest is in view:
 *   - one button per feature (the current one is marked) to go to it;
 *   - the name of the feature on screen (wide screens);
 *   - skip to the overview under the forest.
 * It is navigation only (no tour, no sounds): the visitor's scroll drives the page.
 * Every button has a text name for screen readers; it fits in one row from 360px.
 */
export default function JourneyControls({ active, onGo, onSkip }) {
  return (
    // A sticky holder with no height: the bar floats at the bottom of the screen without taking space.
    <div className="sticky top-[calc(100svh-4.25rem)] z-30 h-0">
      <div className="flex justify-center px-2">
        <div className="lux pointer-events-auto flex max-w-full items-center gap-1 rounded-full border border-ivory/10 bg-pine-950/90 p-1 shadow-[0_20px_40px_-20px_rgb(0_0_0/0.9)]">
          {/* The features. aria-current marks the one on screen. */}
          <nav aria-label="Journey places" className="flex items-center gap-0.5 sm:gap-1">
            {CHAPTERS.map((chapter, index) => (
              <button
                key={chapter.id}
                type="button"
                onClick={() => onGo(index)}
                aria-current={active === index ? 'step' : undefined}
                aria-label={`Go to ${index + 1}: ${chapter.name}`}
                title={chapter.name}
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full font-serif text-xs tabular-nums transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-champagne sm:size-8',
                  active === index ? 'bg-champagne text-pine-950' : 'text-ivory/70 hover:bg-ivory/[0.08] hover:text-ivory',
                )}
              >
                {index + 1}
              </button>
            ))}
          </nav>
          {/* The name of the feature on screen (wide screens only). */}
          <p className="hidden w-52 truncate px-2 text-[0.8125rem] text-ivory/80 md:block" aria-live="polite">
            {active >= 0 ? CHAPTERS[active].name : 'The forest'}
          </p>
          <span className="mx-0.5 h-6 w-px bg-ivory/15" aria-hidden="true" />
          {/* Skip the forest: go to the overview under it. */}
          <button type="button" onClick={onSkip} className="lux-icon-btn" aria-label="Skip to the overview" title="Skip to the overview">
            <SkipForward className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
