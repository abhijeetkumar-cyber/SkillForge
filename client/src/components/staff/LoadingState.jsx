// The spinner icon.
import { LoaderCircle } from 'lucide-react';

/** A loading message for a panel or a page. role="status" tells screen readers once. */
export default function LoadingState({ label = 'Loading…' }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-600">
      <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}
