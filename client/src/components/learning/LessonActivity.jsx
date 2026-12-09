// useEffect starts the timer and the end-of-text watcher; useRef holds the end marker; useState holds what they found.
import { useEffect, useRef, useState } from 'react';
// The icons of the two checks.
import { CircleCheck, Clock, ScrollText } from 'lucide-react';
// The app button and the message box.
import { Alert, Button } from '@/components/ui';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

/** Seconds left of the minimum reading time, counted from the "server" start time. */
function secondsLeftOf(startedAt, minSeconds) {
  const passed = (Date.now() - new Date(startedAt).getTime()) / 1000;
  return Math.max(0, Math.ceil(minSeconds - passed));
}

/**
 * A reading lesson. The complete button unlocks after two checks:
 * the minimum reading time (from the start time the service saved) and reading to the end.
 * The service checks both again; this screen only gives fast feedback.
 *
 * activity: { title, content: [paragraph] }. startedAt: the service start time.
 * rules: { minReadingSeconds }. onSubmit(evidence): a Promise; it throws ApiError on refusal.
 */
export default function LessonActivity({ activity, startedAt, rules, onSubmit }) {
  // The marker under the last paragraph.
  const endRef = useRef(null);
  // Seconds of reading time left.
  const [secondsLeft, setSecondsLeft] = useState(() => secondsLeftOf(startedAt, rules.minReadingSeconds));
  // true once the end marker was on screen.
  const [reachedEnd, setReachedEnd] = useState(false);
  // true while the request runs; the refusal message, if any.
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Count down once a quarter second until the time is up.
  useEffect(() => {
    if (secondsLeft === 0) return undefined;
    const timer = window.setInterval(() => setSecondsLeft(secondsLeftOf(startedAt, rules.minReadingSeconds)), 250);
    return () => window.clearInterval(timer);
  }, [secondsLeft, startedAt, rules.minReadingSeconds]);

  // Watch the end marker. The dialog body scrolls, and a marker hidden by that scroll does not count.
  useEffect(() => {
    const marker = endRef.current;
    if (!marker) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setReachedEnd(true);
    });
    observer.observe(marker);
    return () => observer.disconnect();
  }, []);

  // Both checks done.
  const ready = secondsLeft === 0 && reachedEnd;

  // Send the evidence. A refusal shows its message.
  async function handleComplete() {
    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmit({ reachedEnd: true });
    } catch (submitError) {
      setError(submitError.message);
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The lesson as an open storybook page: a paper page with a red ribbon and an ink spine on the left. */}
      <div className="relative rounded-2xl border-2 border-ink bg-paper py-5 pr-5 pl-8 shadow-[0_3px_0_0_var(--color-ink)]">
        {/* The spine and the ribbon. Decoration only. */}
        <span className="absolute inset-y-0 left-0 w-3 rounded-l-[0.9rem] border-r-2 border-ink bg-wood-500" aria-hidden="true" />
        <span className="absolute -top-1 right-6 h-8 w-3 rounded-b-sm border-2 border-ink bg-berry-500" aria-hidden="true" />
        {/* The lesson text. max-w-prose keeps lines easy to read. */}
        <div className="flex max-w-prose flex-col gap-3 text-[0.9375rem] leading-relaxed text-slate-700">
          {activity.content.map((paragraph) => (
            <p key={paragraph.slice(0, 40)}>{paragraph}</p>
          ))}
        </div>
        {/* The end marker, under the text. */}
        <div ref={endRef} aria-hidden="true" className="h-px" />
      </div>

      {/* The two checks, each with its state. aria-live reads the changes. */}
      <ul aria-live="polite" className="flex flex-col gap-1.5 rounded-xl border-2 border-dashed border-ink/30 bg-sand-100 p-3 text-sm font-medium">
        <li className={cn('flex items-center gap-2', secondsLeft === 0 ? 'text-emerald-700' : 'text-slate-600')}>
          {secondsLeft === 0 ? <CircleCheck className="size-4" aria-hidden="true" /> : <Clock className="size-4" aria-hidden="true" />}
          {secondsLeft === 0 ? 'Reading time done' : `Keep reading: ${secondsLeft} s left`}
        </li>
        <li className={cn('flex items-center gap-2', reachedEnd ? 'text-emerald-700' : 'text-slate-600')}>
          {reachedEnd ? <CircleCheck className="size-4" aria-hidden="true" /> : <ScrollText className="size-4" aria-hidden="true" />}
          {reachedEnd ? 'Read to the end' : 'Scroll to the end of the lesson'}
        </li>
      </ul>

      {/* A refusal from the service. */}
      {error && <Alert variant="error">{error}</Alert>}
      <Button variant="game" onClick={handleComplete} disabled={!ready} isLoading={isSubmitting} loadingText="Checking...">
        Mark lesson as complete
      </Button>
    </div>
  );
}
