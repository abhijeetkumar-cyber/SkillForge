// cn joins class names.
import { cn } from '@/lib/cn';

/**
 * A white section of a staff page. title and actions make a header row with a border under it.
 *   <Panel title="Assignments" actions={<StaffButton>Assign course</StaffButton>}>...</Panel>
 * padded: false lets a table touch the edges.
 */
export default function Panel({ title, description, actions, padded = true, as: Tag = 'section', className, children, ...props }) {
  const hasHeader = Boolean(title || actions);
  return (
    <Tag className={cn('staff-panel', className)} {...props}>
      {hasHeader && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-zinc-600">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(padded && 'p-4 sm:p-5')}>{children}</div>
    </Tag>
  );
}
