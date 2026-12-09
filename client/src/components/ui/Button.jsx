// The spinning circle, shown while the button is busy.
import Spinner from '@/components/ui/Spinner';
// A function that builds the button's class list. It lives in its own file so
// links (<Link>) can look exactly like buttons too.
import { buttonClasses } from '@/components/ui/buttonClasses';

/**
 * The app's button.
 *
 *   <Button onClick={save}>Save</Button>
 *   <Button variant="outline" leftIcon={Plus}>Add lesson</Button>
 *   <Button type="submit" isLoading={isSubmitting} loadingText="Saving">Save</Button>
 *   <Button size="icon" variant="ghost" aria-label="Delete" leftIcon={Trash2} />
 */
export default function Button({
  // The colour style, such as "primary", "outline" or "danger".
  variant = 'primary',
  // The size: "sm", "md", "lg" or "icon" (a square button with only an icon).
  size = 'md',
  // true makes the button stretch to the full width of its parent.
  fullWidth = false,
  // true shows a spinner and blocks clicks, for example while a form is saving.
  isLoading = false,
  // Optional text to show while loading, such as "Saving".
  loadingText,
  // An icon component to show before the text. Renamed so it starts with a capital letter.
  leftIcon: LeftIcon,
  // An icon component to show after the text.
  rightIcon: RightIcon,
  // "button" by default, so a button inside a form does not submit it by accident.
  type = 'button',
  // true greys the button out and blocks clicks.
  disabled = false,
  // Extra classes from the parent.
  className,
  // The button text.
  children,
  // In React 19, ref is a normal prop. It lets a parent reach the real <button> element.
  ref,
  // Every other prop (onClick, aria-label and so on) is collected here.
  ...props
}) {
  // While developing only (import.meta.env.DEV is false in the built app), warn when an
  // icon-only button has no accessible name. Without aria-label or aria-labelledby a
  // screen reader would announce just "button", and the user would not know what it does.
  if (import.meta.env.DEV && size === 'icon' && !props['aria-label'] && !props['aria-labelledby']) {
    // Print the warning in the browser console.
    console.warn('Button: an icon-only button needs an aria-label.');
  }

  // The real HTML button.
  // disabled is true when the parent disabled it OR it is loading, so it cannot be clicked twice.
  // aria-busy tells screen readers the button is working. "|| undefined" drops the attribute when false.
  // buttonClasses picks the classes for this variant and size.
  // {...props} passes on all other props, like onClick.
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...props}
    >
      {/* While loading, show a small spinner in place of the left icon. */}
      {isLoading ? (
        // label={null} means the spinner has no text of its own: aria-busy already says the button is busy.
        // text-current makes the spinner use the button's text colour.
        <Spinner size="sm" label={null} className="text-current" />
      ) : (
        // Not loading: show the left icon if there is one. It is hidden from screen readers.
        LeftIcon && <LeftIcon className="size-4 shrink-0" aria-hidden="true" />
      )}
      {/* The text. While loading, show loadingText if it was given, otherwise the normal text. */}
      {isLoading && loadingText ? loadingText : children}
      {/* The right icon, only when not loading. */}
      {!isLoading && RightIcon && <RightIcon className="size-4 shrink-0" aria-hidden="true" />}
    </button>
  );
}
