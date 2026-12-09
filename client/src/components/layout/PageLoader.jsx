// A spinning loading indicator.
import { Spinner } from '@/components/ui';

/**
 * Full-screen loading state. The router shows it while the code of a lazy
 * page downloads on the first visit (for example, opening /login directly).
 */
export default function PageLoader() {
  // A grid as tall as the screen (min-h-dvh). place-items-center puts the spinner in the middle.
  return (
    <div className="grid min-h-dvh place-items-center">
      {/* label: the text a screen reader announces while the page loads. */}
      <Spinner size="lg" label="Loading page" />
    </div>
  );
}
