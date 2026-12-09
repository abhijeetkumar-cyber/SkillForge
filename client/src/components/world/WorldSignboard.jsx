// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * The page title as a wooden signboard standing in the world: a wood board with paper text,
 * two posts under it and two nail heads. Every page uses it for its <h1>, so the pages feel
 * like places on the islands.
 *
 * eyebrow:     a small line over the title (like "Your training world").
 * title:       the page title (the h1). titleId: an optional id for the h1 (for aria-labelledby).
 * description: an optional line under the title.
 * icon:        an optional lucide icon in a sun badge on the left.
 * actions:     optional buttons or links on the right (or under it on phones).
 * children:    optional extra content under the text (like a progress bar).
 */
export default function WorldSignboard({ eyebrow, title, titleId, description, icon: Icon, actions, children, className }) {
  return (
    <div className={cn('relative pb-5', className)}>
      {/* The two posts behind the board. Decoration only. */}
      <span className="absolute bottom-0 left-10 h-10 w-3.5 rounded-b-md border-x-[3px] border-b-[3px] border-ink bg-wood-500" aria-hidden="true" />
      <span className="absolute right-10 bottom-0 h-10 w-3.5 rounded-b-md border-x-[3px] border-b-[3px] border-ink bg-wood-500" aria-hidden="true" />
      {/* The board. */}
      <div className="toon-sign relative px-5 py-5 sm:px-7 sm:py-6">
        {/* The two nail heads in the top corners. */}
        <span className="absolute top-3 left-3 size-2 rounded-full bg-wood-500" aria-hidden="true" />
        <span className="absolute top-3 right-3 size-2 rounded-full bg-wood-500" aria-hidden="true" />
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {/* The sun badge with the page icon. It floats a little (none with less motion). */}
            {Icon && (
              <span className="float-bob hidden size-14 shrink-0 place-items-center rounded-2xl border-[3px] border-ink bg-sun-400 text-ink shadow-[0_3px_0_0_var(--color-ink)] sm:grid" aria-hidden="true">
                <Icon className="size-7" />
              </span>
            )}
            <div className="min-w-0">
              {eyebrow && <p className="font-display text-sm font-semibold tracking-wide text-sun-200 uppercase">{eyebrow}</p>}
              {/* The page title. text-paper overrides the ink colour of headings. */}
              <h1 id={titleId} className="text-3xl font-bold text-paper text-balance sm:text-4xl">{title}</h1>
              {description && <p className="mt-1.5 max-w-2xl text-sm leading-6 font-medium text-sand-100 sm:text-base">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
        {children && <div className="mt-4">{children}</div>}
      </div>
    </div>
  );
}
