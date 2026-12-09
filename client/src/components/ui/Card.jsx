// cn joins CSS class names and lets later Tailwind classes win over earlier ones.
import { cn } from '@/lib/cn';

// Inner spacing for each padding option.
const PADDING = {
  // No padding, for cards that hold a full-bleed image or a table.
  none: '',
  // 16px on every side.
  sm: 'p-4',
  // 20px on phones, 24px from the "sm" screen width and up. This is the default.
  md: 'p-5 sm:p-6',
  // 24px on phones, 32px on larger screens.
  lg: 'p-6 sm:p-8',
};

/**
 * A white surface for grouped content.
 * "as" changes the HTML element: <Card as="article">, <Card as="section">.
 * "interactive" adds a hover shadow for cards that are links.
 */
export default function Card({ as: Component = 'div', padding = 'md', interactive = false, className, children, ...props }) {
  // Component holds a tag name like "div" or "article". Because the variable
  // starts with a capital letter, JSX renders that tag.
  // "card" is our own utility class from index.css (white background, border, rounded corners, soft shadow).
  // When interactive, card-lift (index.css) raises the card 2px and grows its shadow on
  // mouse hover, and grows the shadow when anything inside has keyboard focus.
  return (
    <Component
      className={cn('card', PADDING[padding], interactive && 'card-lift', className)}
      {...props}
    >
      {/* Whatever was placed between <Card> and </Card>. */}
      {children}
    </Component>
  );
}
