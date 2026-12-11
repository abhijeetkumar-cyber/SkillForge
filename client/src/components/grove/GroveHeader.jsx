// cn joins CSS class names.
import { cn } from '@/lib/cn';

/**
 * The title of a learner page, set straight on the forest like the landing page headlines: a small gold
 * label, a large editorial serif title in ivory and a short line under it. No panel and no board: the
 * forest shade (WorldBackdrop) keeps the ivory text easy to read (about 10:1 on the deep green).
 *
 * eyebrow:     a small line over the title (like "Good morning").
 * title:       the page title (the h1). titleId: an optional id for the h1 (for aria-labelledby).
 * description: an optional line under the title.
 * actions:     optional buttons or links on the right (or under it on phones).
 * children:    optional extra content under the text (like the path progress).
 */
export default function GroveHeader({ eyebrow, title, titleId, description, actions, children, className }) {
  return (
    <header className={cn('pt-2 pb-2 sm:pt-6', className)}>
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 max-w-3xl">
          {/* The label: a short gold line, then spaced capitals in soft gold. */}
          {eyebrow && (
            <p className="flex items-center gap-3 font-sans text-[0.6875rem] font-semibold tracking-[0.24em] text-gold-200 uppercase">
              <span className="h-px w-8 bg-gold-500" aria-hidden="true" />
              {eyebrow}
            </p>
          )}
          {/* The page title. text-ivory-50 overrides the deep green of headings. */}
          <h1 id={titleId} className="grove-display mt-3 text-4xl break-words text-ivory-50 sm:text-5xl">{title}</h1>
          {description && <p className="mt-3 max-w-2xl text-[0.9375rem] leading-7 text-ivory-50/75">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-5">{children}</div>}
    </header>
  );
}
