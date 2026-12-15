// An inbox icon, used when no other icon is given.
import { Inbox } from 'lucide-react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

/**
 * What a list shows when it has nothing to show.
 *   <EmptyState title="No courses found" description="Try another search."
 *               action={<Button onClick={clearFilters}>Clear filters</Button>} />
 *
 * Props:
 *   icon:         the icon component to show. Default Inbox.
 *   title:        the main message.
 *   description:  optional extra text.
 *   action:       an optional element, usually a button.
 *   headingLevel: which heading tag to use (3 means <h3>), so headings stay in order on each page.
 *   className:    extra classes from the parent.
 */
export default function EmptyState({ icon: Icon = Inbox, title, description, action, headingLevel = 3, className }) {
  // Build the tag name, such as "h3". JSX renders it because the variable starts with a capital letter.
  const Heading = `h${headingLevel}`;

  // A centred column inside a dashed, rounded, warm white box with lots of padding.
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-paper px-6 py-12 text-center',
        className,
      )}
    >
      {/* A 56px soft sage circle with a thin gold edge and the icon centred inside (grid + place-items-center). */}
      <span className="grid size-14 place-items-center rounded-full bg-forest-100 text-forest-700 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-gold-500)_40%,transparent)]">
        {/* The icon is decoration only, so it is hidden from screen readers. */}
        <Icon className="size-6" aria-hidden="true" />
      </span>
      {/* The title, in the heading tag chosen above. */}
      <Heading className="mt-4 text-lg text-slate-900">{title}</Heading>
      {/* The optional description. max-w-sm keeps lines short and easy to read. */}
      {description && <p className="mt-1 max-w-sm text-sm text-slate-600">{description}</p>}
      {/* The optional action, with space above it. */}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
