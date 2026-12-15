// React hooks: the facade state and the slide clock.
import { useEffect, useRef, useState } from 'react';
// useQuery gets the address of an uploaded video.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { ExternalLink, Pause, Play, PlayCircle } from 'lucide-react';
// UI kit parts.
import { Alert, Button, ProgressBar, Spinner, buttonClasses } from '@/components/ui';
// The cache keys.
import { queryKeys, SIGNED_LINK_QUERY } from '@/lib/queryClient';
// The stored file's address.
import { getFileUrl } from '@/services/fileStorageService';

/**
 * A YouTube or Vimeo video inside the lesson. It shows a play button first ("click to load"):
 * the player of the other site loads only when the trainee presses it, and that press is the proof
 * that the video was started (onStart saves it on the "server").
 */
function EmbeddedVideo({ title, link, onStart }) {
  const [started, setStarted] = useState(false);
  const siteName = link.provider === 'youtube' ? 'YouTube' : 'Vimeo';
  async function start() {
    setStarted(true);
    await onStart();
  }
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl border border-gold-500/25 bg-forest-950 shadow-[0_30px_60px_-34px_rgb(0_0_0/0.8)]">
      {started ? (
        <iframe
          src={`${link.embedUrl}&autoplay=1`}
          title={`Video: ${title}`}
          className="absolute inset-0 size-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button type="button" onClick={start} className="group absolute inset-0 grid place-items-center bg-[radial-gradient(70%_90%_at_50%_40%,color-mix(in_oklab,var(--color-forest-700)_45%,transparent),transparent_70%)] text-ivory-50 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-gold-500">
          <span className="flex flex-col items-center gap-2">
            {/* A gold play disc that grows a little on hover (mouse only). */}
            <span className="grid size-16 place-items-center rounded-full bg-gold-500 text-forest-950 shadow-[0_14px_30px_-12px_color-mix(in_oklab,var(--color-gold-500)_80%,transparent)] transition-transform duration-300 ease-out-strong group-hover:scale-105 motion-reduce:transition-none" aria-hidden="true">
              <Play className="ml-1 size-7" />
            </span>
            <span className="mt-1 text-base font-medium">Play video</span>
            <span className="text-xs text-ivory-50/70">Plays from {siteName}</span>
          </span>
        </button>
      )}
    </div>
  );
}

/** A video on another site: a button that opens it in a new tab (the click is the proof it was opened). */
function ExternalVideo({ link, onStart }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-gold-500/25 bg-forest-900 p-5 text-ivory-50 sm:flex-row sm:items-center">
      <PlayCircle className="size-10 shrink-0 text-gold-200" aria-hidden="true" />
      <p className="flex-1 text-sm text-ivory-50/80">This video plays on another website. Open it, watch it, then come back here.</p>
      <a href={link.url} target="_blank" rel="noopener noreferrer" onClick={() => onStart()} className={buttonClasses({ variant: 'game' })}>
        <ExternalLink className="size-4" aria-hidden="true" /> Open video<span className="sr-only"> in a new tab</span>
      </a>
    </div>
  );
}

/**
 * An uploaded video file in the browser's player. It tells the page when the video really plays
 * (onPlayingChange(true)) and when it stops: pause, end, or waiting for data (onPlayingChange(false)).
 * The page sends the server heartbeats only while it plays; the server counts the watch time.
 */
function StoredVideo({ file, onPlayingChange }) {
  // A video link lasts 4 hours. Never swap it while the video shows (a new src starts the video again);
  // the next opening gets a fresh one (SIGNED_LINK_QUERY).
  const urlQuery = useQuery({ queryKey: queryKeys.fileUrl(file.id), queryFn: () => getFileUrl(file.id), ...SIGNED_LINK_QUERY });
  if (urlQuery.isPending) return <Spinner label="Loading the video" className="text-gold-200" />;
  if (urlQuery.isError) return <Alert variant="error" title="The video could not be loaded">{urlQuery.error.message}</Alert>;
  return (
    <video
      src={urlQuery.data.url}
      controls
      // "playing" fires when the picture really moves (also after a wait for data).
      onPlaying={() => onPlayingChange(true)}
      // A pause, the end, or a wait for data stops the count.
      onPause={() => onPlayingChange(false)}
      onEnded={() => onPlayingChange(false)}
      onWaiting={() => onPlayingChange(false)}
      className="aspect-video w-full rounded-2xl border border-gold-500/25 bg-black shadow-[0_30px_60px_-34px_rgb(0_0_0/0.8)]"
    />
  );
}

/**
 * The demo slide video (an older course with key points and no file): the key points play as slides on a clock.
 * The clock stops while the tab is hidden, and there is no seeking. Like an uploaded video, it tells the page
 * when it plays (onPlayingChange), and the page sends the server heartbeats.
 */
function SlideVideo({ title, durationSeconds, keyPoints, onPlayingChange }) {
  const [watched, setWatched] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const lastTickRef = useRef(0);
  // The clock: add the time that passed while playing and visible.
  useEffect(() => {
    if (!isPlaying) return undefined;
    lastTickRef.current = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const passed = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      if (!document.hidden) setWatched((value) => Math.min(durationSeconds, value + passed));
    }, 200);
    return () => window.clearInterval(timer);
  }, [isPlaying, durationSeconds]);
  // Stop at the end.
  useEffect(() => {
    if (watched >= durationSeconds) setIsPlaying(false);
  }, [watched, durationSeconds]);
  // Tell the page when the slides play and when they stop.
  useEffect(() => {
    onPlayingChange(isPlaying);
  }, [isPlaying, onPlayingChange]);
  const slide = Math.min(keyPoints.length - 1, Math.floor((watched / durationSeconds) * keyPoints.length));
  return (
    <div className="space-y-3">
      <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl border border-gold-500/25 bg-[radial-gradient(80%_100%_at_50%_0%,var(--color-forest-700),var(--color-forest-950)_70%)] p-6 text-center text-ivory-50">
        {watched === 0 ? (
          <div className="flex flex-col items-center gap-2">
            <PlayCircle className="size-12 text-gold-200" aria-hidden="true" />
            <p className="font-serif text-xl">{title}</p>
            <p className="text-xs text-ivory-50/70">Key points, one after another</p>
          </div>
        ) : (
          <p className="max-w-md font-serif text-xl sm:text-2xl">
            <span className="mb-3 block font-sans text-[0.6875rem] font-semibold tracking-[0.2em] text-gold-200 uppercase">Key point {slide + 1} of {keyPoints.length}</span>
            {keyPoints[slide]}
          </p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <Button variant="secondary" size="icon" onClick={() => setIsPlaying((value) => !value)} disabled={watched >= durationSeconds} aria-label={isPlaying ? 'Pause video' : 'Play video'}>
          {isPlaying ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
        </Button>
        <ProgressBar className="flex-1" size="sm" tone="dark" value={watched} max={durationSeconds} label={`${Math.floor(watched)} s of ${durationSeconds} s watched`} />
      </div>
    </div>
  );
}

/**
 * The video part of a lesson, the same place in every lesson:
 *   a YouTube or Vimeo link: the player inside the page (after "Play video");
 *   another link: an "Open video" button;
 *   an uploaded file: the browser's player;
 *   the demo slides: the slide player;
 *   no video: nothing.
 * onStart(): the trainee started a video link (the page saves it).
 * onPlayingChange(playing): an uploaded video (or the slides) started or stopped playing (the page sends heartbeats).
 */
export default function VideoBlock({ activity, onStart, onPlayingChange }) {
  const link = activity.videoLink;
  let player = null;
  if (link && link.embedUrl) player = <EmbeddedVideo title={activity.title} link={link} onStart={onStart} />;
  else if (link) player = <ExternalVideo link={link} onStart={onStart} />;
  else if (activity.videoFile) player = <StoredVideo file={activity.videoFile} onPlayingChange={onPlayingChange} />;
  else if (activity.type === 'video' && activity.keyPoints?.length > 0 && activity.durationSeconds) {
    player = <SlideVideo title={activity.title} durationSeconds={activity.durationSeconds} keyPoints={activity.keyPoints} onPlayingChange={onPlayingChange} />;
  }
  if (!player) return null;
  return (
    <section aria-label="Video" className="space-y-2">
      {player}
    </section>
  );
}
