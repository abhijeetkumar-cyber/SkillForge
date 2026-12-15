// useEffect runs code after render, useId makes unique ids, useRef holds a value or a DOM element.
import { useEffect, useId, useRef } from 'react';
// An "X" icon for the close button.
import { X } from 'lucide-react';
// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// The maximum width of the dialog for each size.
const SIZES = {
  // About 384px wide, for short questions.
  sm: 'max-w-sm',
  // About 512px wide. This is the default.
  md: 'max-w-lg',
  // About 672px wide, for forms.
  lg: 'max-w-2xl',
};

/**
 * A dialog built on the native <dialog> element. The browser gives us:
 * focus kept inside, Escape to close, the page behind made inert,
 * and focus returned to the opening button on close.
 *
 *   <Modal open={isOpen} onClose={() => setIsOpen(false)} title="Delete course?"
 *          footer={<Button variant="danger" onClick={remove}>Delete</Button>}>
 *     This cannot be undone.
 *   </Modal>
 */
export default function Modal({
  // true shows the dialog, false hides it. The parent owns this state.
  open,
  // A function the dialog calls when it wants to close (X button, Escape or backdrop click).
  onClose,
  // The heading text at the top.
  title,
  // Optional smaller text under the heading.
  description,
  // The main content of the dialog.
  children,
  // Optional buttons at the bottom.
  footer,
  // "sm", "md" or "lg". Controls the width.
  size = 'md',
  // true lets a click on the dark area outside the dialog close it.
  closeOnBackdrop = true,
  // Extra classes for the <dialog>.
  className,
}) {
  // A ref to the real <dialog> element, so we can call its showModal() and close() methods.
  const dialogRef = useRef(null);
  // Remembers if the last mouse or finger press started on the backdrop.
  // A ref (not state) because changing it should not re-render the component.
  const pressStartedOnBackdrop = useRef(false);
  // Unique ids for the heading and the description.
  const titleId = useId();
  const descriptionId = useId();

  // Keep the native dialog in step with the "open" prop.
  // This runs after every render where "open" changed.
  useEffect(() => {
    // Get the real <dialog> element.
    const dialog = dialogRef.current;
    // Stop if it is not in the page yet.
    if (!dialog) return;
    // We want it open but it is closed: open it as a modal (with backdrop and focus trap).
    if (open && !dialog.open) dialog.showModal();
    // We want it closed but it is open: close it.
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Stop the page behind the dialog from scrolling while it is open.
  useEffect(() => {
    // Nothing to do while closed.
    if (!open) return undefined;
    // Save the current overflow value so we can put it back later.
    const previousOverflow = document.body.style.overflow;
    // overflow "hidden" on the body turns off page scrolling.
    document.body.style.overflow = 'hidden';
    // The cleanup function. React runs it when the dialog closes or the component is removed.
    return () => {
      // Put back the old value, so the page can scroll again.
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  // The dialog content fills the <dialog> box, so a press whose target is
  // the <dialog> element itself is a press on the backdrop. Both the press
  // and the release must be on the backdrop: a text selection that starts
  // inside the dialog and ends outside it must not close the dialog.
  function handlePointerDown(event) {
    // Remember if this press started on the backdrop.
    pressStartedOnBackdrop.current = event.target === dialogRef.current;
  }

  // Runs when a click finishes (press and release).
  function handleClick(event) {
    // Close only if backdrop closing is allowed, the press started on the backdrop
    // and the release also happened on the backdrop.
    if (closeOnBackdrop && pressStartedOnBackdrop.current && event.target === dialogRef.current) {
      // Ask the parent to close the dialog.
      onClose();
    }
  }

  // The native dialog element.
  // aria-labelledby names the dialog with its heading, so screen readers say "Delete course?, dialog".
  // aria-describedby points at the description, but only when there is one.
  // onClose fires when the browser closes it, for example when the user presses Escape.
  // onPointerDown and onClick handle closing on a backdrop click (see the functions above).
  // The classes centre the dialog (m-auto), keep a 1rem gap at the screen edges on phones,
  // round the corners, draw the thick ink outline and its solid base, and darken the page behind (backdrop:*).
  // dialog-enter (index.css) fades the dialog in from 96% size, and fades in the page cover.
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      className={cn(
        'dialog-enter m-auto w-[calc(100%-2rem)] rounded-3xl border border-line bg-paper p-0 text-slate-800 shadow-[0_40px_80px_-30px_color-mix(in_oklab,var(--color-forest-950)_60%,transparent)] backdrop:bg-forest-950/55',
        SIZES[size],
        className,
      )}
    >
      {/* Render the content only while open, so closed dialogs do not keep old form values. */}
      {open && (
        // A column no taller than the screen minus 2rem (dvh follows the real height you can see on phones).
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          {/* The header row: title on the left, close button on the right, with a line under it. */}
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div>
              {/* The heading. Its id is used by aria-labelledby on the dialog. */}
              <h2 id={titleId} className="text-xl font-semibold">
                {title}
              </h2>
              {/* The optional description. Its id is used by aria-describedby on the dialog. */}
              {description && (
                <p id={descriptionId} className="mt-1 text-sm text-slate-600">
                  {description}
                </p>
              )}
            </div>
            {/* The close button. aria-label gives this icon-only button a name for screen readers. */}
            {/* focus-ring shows an outline on keyboard focus. -m-1 lets the larger click area */}
            {/* stick out a little without moving the icon. */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="focus-ring -m-1 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
            >
              {/* Decoration only, hidden from screen readers. */}
              <X className="size-5" aria-hidden="true" />
            </button>
          </header>

          {/* The body. overflow-y-auto adds a scroll bar here when the content is too tall. */}
          <div className="overflow-y-auto px-5 py-4 sm:px-6">{children}</div>

          {/* The optional footer with the buttons. On phones the buttons stack in reverse order, */}
          {/* so the main button is on top. From "sm" up they sit in a row on the right. */}
          {footer && (
            <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
