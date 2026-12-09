// useEffect runs the play clock; useRef holds the last tick time; useState holds the watched time.
import { useEffect, useRef, useState } from 'react';
// motion cross-fades the slides; AnimatePresence lets the old slide leave.
import { AnimatePresence, motion } from 'motion/react';
// The player icons.
import { CirclePlay, Pause, Play } from 'lucide-react';
// The app button, message box and progress bar.
import { Alert, Button, ProgressBar } from '@/components/ui';

/**
 * A short demo video: the key points play as slides with a clock.
 * There is no seek bar, and the clock stops while the tab is hidden,
 * so the watched time is real. The service checks it against its own clock too.
 *
 * activity: { durationSeconds, keyPoints }. rules: { videoWatchRatio }.
 * onSubmit(evidence): a Promise; it throws ApiError on refusal.
 */
export default function VideoActivity({ activity, rules, onSubmit }) {
  const duration = activity.durationSeconds;
  // Seconds watched, and whether it plays now.
  const [watched, setWatched] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  // The time of the last tick, to add the real time that passed.
  const lastTickRef = useRef(0);
  // Request state.
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // The play clock: add the real time passed, 5 times a second, while playing and the tab is in front.
  useEffect(() => {
    if (!isPlaying) return undefined;
    lastTickRef.current = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const passed = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      // A hidden tab does not count.
      if (document.hidden) return;
      setWatched((value) => Math.min(duration, value + passed));
    }, 200);
    return () => window.clearInterval(timer);
  }, [isPlaying, duration]);

  // Stop at the end. Pause when the tab goes to the back.
  useEffect(() => {
    if (watched >= duration) setIsPlaying(false);
  }, [watched, duration]);
  useEffect(() => {
    const pauseWhenHidden = () => document.hidden && setIsPlaying(false);
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  // The slide for the watched time.
  const slideCount = activity.keyPoints.length;
  const slide = Math.min(slideCount - 1, Math.floor((watched / duration) * slideCount));
  // Enough watched to complete.
  const canComplete = watched >= duration * rules.videoWatchRatio;
  const ended = watched >= duration;

  // Send the evidence.
  async function handleComplete() {
    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmit({ watchedSeconds: Math.floor(watched * 10) / 10 });
    } catch (submitError) {
      setError(submitError.message);
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* The cinema: a 16:9 screen in an ink frame, with red curtains on both sides. */}
      <div className="relative aspect-video overflow-hidden rounded-2xl border-[3px] border-ink bg-ink text-paper shadow-[0_4px_0_0_var(--color-ink)]">
        {/* The curtains. Decoration only. */}
        <span className="absolute inset-y-0 left-0 w-[7%] rounded-r-[40%] border-r-2 border-ink bg-berry-600" aria-hidden="true" />
        <span className="absolute inset-y-0 right-0 w-[7%] rounded-l-[40%] border-l-2 border-ink bg-berry-600" aria-hidden="true" />
        {/* The current key point, cross-faded when the slide changes. */}
        <AnimatePresence mode="wait">
          <motion.div
            key={watched === 0 ? 'cover' : slide}
            className="absolute inset-0 grid place-items-center p-6 text-center"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            {watched === 0 ? (
              // The cover before the first play.
              <div className="flex flex-col items-center gap-2">
                <CirclePlay className="size-12 text-sun-400" aria-hidden="true" />
                <p className="font-display text-lg font-semibold">{activity.title}</p>
              </div>
            ) : (
              <p className="max-w-md text-lg font-semibold sm:text-xl">
                <span className="mb-2 block font-display text-xs font-semibold tracking-widest text-sun-300 uppercase">
                  Key point {slide + 1} of {slideCount}
                </span>
                {activity.keyPoints[slide]}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* The controls: play or pause, and the time bar (no seeking). */}
      <div className="flex items-center gap-3">
        <Button
          variant="secondary"
          size="icon"
          onClick={() => setIsPlaying((value) => !value)}
          disabled={ended}
          aria-label={isPlaying ? 'Pause video' : 'Play video'}
        >
          {isPlaying ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
        </Button>
        <ProgressBar
          className="flex-1"
          size="sm"
          label={`${Math.floor(watched)} s of ${duration} s watched`}
          value={watched}
          max={duration}
          variant={canComplete ? 'success' : 'brand'}
        />
      </div>

      {/* The key points as text, for screen readers and anyone who prefers reading. */}
      <details className="rounded-xl border-2 border-ink/20 bg-sand-100 p-3 text-sm text-slate-700">
        <summary className="focus-ring cursor-pointer rounded font-display font-semibold text-ink">Transcript</summary>
        <ol className="mt-2 list-decimal pl-5">
          {activity.keyPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ol>
      </details>

      {error && <Alert variant="error">{error}</Alert>}
      <Button variant="game" onClick={handleComplete} disabled={!canComplete} isLoading={isSubmitting} loadingText="Checking...">
        {canComplete ? 'Mark video as watched' : `Watch at least ${Math.round(rules.videoWatchRatio * 100)}% to complete`}
      </Button>
    </div>
  );
}
