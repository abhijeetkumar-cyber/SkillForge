// useEffect opens and closes the native dialog; useId links the title; useRef keeps the element.
import { useEffect, useId, useRef } from 'react';
// The close icon.
import { X } from 'lucide-react';
// cn joins class names.
import { cn } from '@/lib/cn';

// The widths.
const SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

/**
 * A plain dialog on the native <dialog> element (focus stays inside, Escape closes, the page
 * behind is inert, focus goes back to the opener). No animation.
 *   <StaffDialog open={open} onClose={close} title="Publish updates" footer={<StaffButton>Publish</StaffButton>}>...</StaffDialog>
 */
export default function StaffDialog({ open, onClose, title, description, size = 'md', footer, children, className }) {
  const ref = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  // Open with showModal() (the modal mode), close with close().
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // Escape (and close()) send "close": tell the parent.
      onClose={onClose}
      className={cn('m-auto w-[calc(100%-2rem)] rounded-lg border border-zinc-300 bg-white p-0 text-zinc-800 shadow-xl backdrop:bg-zinc-950/40', SIZES[size], className)}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col font-sans">
          <header className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-semibold text-zinc-900">{title}</h2>
              {description && <p id={descriptionId} className="mt-1 text-sm text-zinc-600">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="sbtn sbtn-ghost size-8 p-0">
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-zinc-200 bg-zinc-50 px-5 py-3">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
