// React hooks: the checks of a lesson, the quiz result, the end marker of the reading and the video heartbeats.
import { useCallback, useEffect, useState } from 'react';
// The address parts and links.
import { Link, useParams } from 'react-router';
// TanStack Query: load the course and the activity, send the completion.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// Icons.
import { Award, BookOpen, ChevronRight, Hourglass, Route, Sparkles, TriangleAlert, Undo2 } from 'lucide-react';
// The trainee lesson parts.
import AssessmentFacts from '@/components/learn/AssessmentFacts';
import CourseOutlineList from '@/components/learn/CourseOutlineList';
import HandInForm from '@/components/learn/HandInForm';
import LessonActionBar from '@/components/learn/LessonActionBar';
import MaterialsBlock from '@/components/learn/MaterialsBlock';
import QuizForm from '@/components/learn/QuizForm';
import VideoBlock from '@/components/learn/VideoBlock';
// UI kit parts.
import { Alert, Badge, Spinner, buttonClasses } from '@/components/ui';
// The activity kinds, their words and the statuses; the review states.
import { ACTIVITY_STATUS, ACTIVITY_TYPE_LABELS, ACTIVITY_TYPES, REVIEWED_TYPES } from '@/constants/learning';
import { REVIEW_STATUS, REVIEW_STATUS_LABELS } from '@/constants/courses';
// The lesson place: the forest stops and a deep green cover fades over it, so nothing moves while the trainee works.
import useWorldStation from '@/hooks/useWorldStation';
// The cache keys and the date text.
import { queryKeys } from '@/lib/queryClient';
import { formatDate } from '@/lib/dates';
// The course learning API.
import { completeActivity, getCourseLearning, markVideoOpened, openActivity, sendVideoProgress } from '@/services/courseLearningService';

// The id of the quiz or hand-in form, so the action bar can send it.
const FORM_ID = 'activity-form';
// The small grace the server gives for timer rounding (seconds), so the check here agrees with its check.
const SERVER_TOLERANCE_SECONDS = 0.4;

/** Seconds left of the minimum reading time, counted from the start time the service saved. */
function secondsLeftOf(startedAt, minSeconds) {
  if (!startedAt) return 0;
  return Math.max(0, Math.ceil(minSeconds - (Date.now() - new Date(startedAt).getTime()) / 1000));
}

/** A plain section of the lesson: a white card with a serif heading. */
function Block({ title, children }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
      <h2 className="text-xl">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** The "course completed" message: a gold mark, the words, the way to the path and back to the course. */
function CourseDone({ title, courseId }) {
  return (
    <div role="status" className="flex flex-col gap-4 rounded-2xl border border-gold-500/40 bg-forest-900 p-6 text-ivory-50 sm:flex-row sm:items-center">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gold-500 text-forest-950" aria-hidden="true"><Award className="size-6" /></span>
      <div className="flex-1">
        <p className="font-serif text-2xl text-ivory-50">Course completed</p>
        <p className="mt-1 text-sm text-ivory-50/75">{title ? `You finished “${title}”.` : 'You finished this course.'} Its lessons are closed now, and the next course on your path opens.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to="/path" className={buttonClasses({ variant: 'game' })}><Route className="size-4" aria-hidden="true" /> See my path</Link>
        {courseId && <Link to={`/courses/${courseId}`} className="lux-btn-ghost min-h-11 px-5 text-sm">Course page</Link>}
      </div>
    </div>
  );
}

/**
 * The lesson, video, quiz and assignment page: /courses/:courseId/learn/:activityId.
 * Every lesson has the same layout, top to bottom:
 *   1. What you will learn   2. the video (when there is one)   3. the reading text
 *   4. the PDFs and materials (Preview, Download)   5. the action bar (Mark complete, Next lesson).
 * A quiz or an assignment shows its facts (questions, marks, pass mark, attempts, deadline, status,
 * score, feedback) above the questions or the hand-in form, with the same action bar.
 * The service checks all work (reading time, read to the end, video, answers, the hand-in); this page
 * only shows the checks early. After a saved course completion it says so and links to the path.
 */
export default function LearnPage() {
  useWorldStation('lesson');
  const { courseId, activityId } = useParams();
  const queryClient = useQueryClient();
  const learningQuery = useQuery({ queryKey: queryKeys.courseLearning(courseId), queryFn: () => getCourseLearning(courseId) });
  // Opening saves the start time on the "server"; no refetch on focus, so the page stays as it is.
  const activityQuery = useQuery({ queryKey: queryKeys.courseActivity(activityId), queryFn: () => openActivity(activityId), refetchOnWindowFocus: false, retry: false });

  // The lesson checks: reading time, read to the end, video started or watched.
  const data = activityQuery.data;
  const activity = data?.activity;
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [reachedEnd, setReachedEnd] = useState(false);
  const [videoStarted, setVideoStarted] = useState(false);
  // An uploaded video: is it playing now, and the watch time the SERVER counted from the heartbeats.
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [serverWatched, setServerWatched] = useState(0);
  // The last failed quiz try (marks each question), and a key that clears the quiz form for a retry.
  const [quizResult, setQuizResult] = useState(null);
  const [quizKey, setQuizKey] = useState(0);
  // The last saved result: the course completed, or the work waits for review.
  const [saved, setSaved] = useState(null);
  // The marker under the reading text (a callback ref: the effect below runs again when it mounts).
  const [endMarker, setEndMarker] = useState(null);

  // A new activity starts with fresh checks.
  useEffect(() => {
    setReachedEnd(false);
    setVideoStarted(false);
    setVideoPlaying(false);
    setServerWatched(0);
    setQuizResult(null);
    setSaved(null);
  }, [activityId]);

  // The reading clock, from the start time the service saved.
  const startedAt = data?.startedAt ?? null;
  const minSeconds = data?.rules.minReadingSeconds ?? 0;
  useEffect(() => {
    setSecondsLeft(secondsLeftOf(startedAt, minSeconds));
    if (!startedAt) return undefined;
    const timer = window.setInterval(() => setSecondsLeft(secondsLeftOf(startedAt, minSeconds)), 500);
    return () => window.clearInterval(timer);
  }, [startedAt, minSeconds]);

  // "Read to the end": the marker under the reading text is on screen, or the page was scrolled past it.
  // A scroll check (not only an observer) also counts a jump to the end, for example with the End key.
  useEffect(() => {
    if (!endMarker || reachedEnd) return undefined;
    const checkEnd = () => {
      // The top of the marker is above the bottom of the screen: the reader got there.
      if (endMarker.getBoundingClientRect().top <= window.innerHeight) setReachedEnd(true);
    };
    // A short lesson can fit on the screen at once.
    checkEnd();
    window.addEventListener('scroll', checkEnd, { passive: true });
    window.addEventListener('resize', checkEnd);
    return () => {
      window.removeEventListener('scroll', checkEnd);
      window.removeEventListener('resize', checkEnd);
    };
  }, [endMarker, reachedEnd]);

  // The server's count when the activity opens (a trainee who comes back keeps the time already counted).
  const openedWatched = data?.watchedSeconds ?? 0;
  useEffect(() => {
    setServerWatched((value) => Math.max(value, openedWatched));
  }, [openedWatched]);

  // Video heartbeats: only for an uploaded video (or the slides) that is still to do and was started on the server.
  const isBeatVideo = activity?.type === ACTIVITY_TYPES.VIDEO && !activity?.videoLink;
  const beatsOn = Boolean(isBeatVideo && data?.startedAt && data?.status === ACTIVITY_STATUS.CURRENT && !saved);
  const beatMs = (data?.rules.videoBeatSeconds ?? 5) * 1000;
  useEffect(() => {
    if (!beatsOn || !videoPlaying) return undefined;
    /** One heartbeat; the answer is the server's count. A failed beat changes nothing (the next one counts). */
    const beat = (paused) =>
      sendVideoProgress(activityId, { paused })
        .then((answer) => setServerWatched((value) => Math.max(value, answer?.watchedSeconds ?? 0)))
        .catch(() => null);
    // The first beat starts the server's clock; then one about every beatMs while the video plays.
    beat(false);
    const timer = window.setInterval(() => beat(false), beatMs);
    // Pause, end, a new activity or leaving the page: stop the clock with a paused beat.
    return () => {
      window.clearInterval(timer);
      beat(true);
    };
  }, [beatsOn, videoPlaying, beatMs, activityId]);

  /** Refresh everything a completion changes: the course, this activity, the dashboard and the path. */
  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.courseLearning(courseId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.courseActivity(activityId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.courseDetails(courseId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  }, [queryClient, courseId, activityId]);

  // Send the evidence. A failed quiz comes back with passed: false (no credit, the marks show).
  const complete = useMutation({
    mutationFn: (evidence) => completeActivity(activityId, evidence),
    onSuccess: (result) => {
      if (!result.passed) {
        setQuizResult(result);
        queryClient.invalidateQueries({ queryKey: queryKeys.courseActivity(activityId) });
        return;
      }
      setQuizResult(null);
      setSaved(result);
      refresh();
    },
  });

  // The video link was started: save it on the "server" (the completion check needs it).
  const startVideo = useCallback(async () => {
    setVideoStarted(true);
    try {
      await markVideoOpened(activityId);
    } catch {
      // A completed or locked lesson: nothing to save.
    }
  }, [activityId]);
  // An uploaded video started or stopped playing (the effect above sends the heartbeats).
  const reportPlaying = useCallback((playing) => setVideoPlaying(playing), []);

  // Loading and errors (a locked course or activity, a course that is completed or not assigned).
  if (activityQuery.isPending || learningQuery.isPending) {
    return (
      <div className="world-page container-page pt-10">
        <div className="toon-panel grid place-items-center p-10"><Spinner label="Opening the lesson" /></div>
      </div>
    );
  }
  if (activityQuery.isError || learningQuery.isError) {
    const error = activityQuery.error ?? learningQuery.error;
    // A completed course (for example, after the trainer passed the last work) is good news, not an error.
    if (error.code === 'COURSE_COMPLETED') {
      return (
        <div className="world-page container-page pt-10">
          <title>Course completed | SkillForge</title>
          {/* The way to the path, and back to the course page (score and certificate). */}
          <div className="max-w-3xl"><CourseDone courseId={courseId} /></div>
        </div>
      );
    }
    return (
      <div className="world-page container-page pt-10">
        <title>Lesson | SkillForge</title>
        <div className="toon-panel max-w-2xl p-6">
          <Alert variant={error.status === 403 || error.status === 409 ? 'warning' : 'error'} title="This lesson cannot open">
            {error.message}
          </Alert>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to={`/courses/${courseId}`} className={buttonClasses({ variant: 'primary' })}>Back to the course</Link>
            <Link to="/path" className={buttonClasses({ variant: 'outline' })}>My learning path</Link>
          </div>
        </div>
      </div>
    );
  }

  const learning = learningQuery.data;
  // reviewOnly: the course is completed, so the item opens to read again and nothing new is saved.
  const reviewOnly = Boolean(data.reviewOnly);
  const isCompleted = data.status === ACTIVITY_STATUS.COMPLETED || Boolean(saved) || reviewOnly;
  const isQuiz = activity.type === ACTIVITY_TYPES.QUIZ;
  const isReviewed = REVIEWED_TYPES.includes(activity.type);
  const isReading = !isQuiz && !isReviewed;
  const submission = saved?.submission ?? data.submission;
  const returned = !saved && submission?.status === REVIEW_STATUS.RETURNED;
  const attempts = quizResult?.attempts ?? data.attempts;
  const noAttemptsLeft = Boolean(attempts && !attempts.canAttempt && !isCompleted);
  // The quiz score to show after a pass (the saved result, or the newest try).
  const quizScore = saved?.score ?? data.lastAttempt?.score ?? null;

  // The checks of a lesson or a video.
  const link = activity.videoLink;
  const hasFileOrSlides = activity.type === ACTIVITY_TYPES.VIDEO && !link;
  // The watch time the server needs: a part (videoWatchRatio) of the video length the trainer saved.
  const needed = (activity.durationSeconds ?? 0) * (data.rules.videoWatchRatio ?? 0.9);
  const watchedEnough = needed > 0 && serverWatched + SERVER_TOLERANCE_SECONDS >= needed;
  const checks = [];
  if (isReading && !isCompleted) {
    if (activity.type === ACTIVITY_TYPES.LESSON || link) checks.push({ label: secondsLeft > 0 ? `Keep reading: ${secondsLeft} s` : 'Reading time done', done: secondsLeft === 0 });
    if (activity.type === ACTIVITY_TYPES.LESSON) checks.push({ label: 'Read to the end', done: reachedEnd });
    if (link) checks.push({ label: link.embedUrl ? 'Play the video' : 'Open the video', done: videoStarted || data.videoOpened });
    if (hasFileOrSlides) {
      // The label shows the server's count until it is enough.
      const percent = Math.round((data.rules.videoWatchRatio ?? 0.9) * 100);
      const counted = watchedEnough ? '' : ` (${Math.floor(serverWatched)} of ${Math.ceil(needed)} s)`;
      checks.push({ label: `Watch ${percent}% of the video${counted}`, done: watchedEnough });
    }
  }
  const ready = checks.every((check) => check.done);

  /** The evidence of a lesson or a video. */
  function completeReading() {
    if (activity.type === ACTIVITY_TYPES.LESSON) complete.mutate({ reachedEnd: true });
    // A video link or an uploaded video: no fields. The server uses the video-opened call or its heartbeat count.
    else complete.mutate({});
  }

  // The main button of the action bar for each kind.
  let primary = null;
  if (!isCompleted && isReading) primary = { label: 'Mark complete', onClick: completeReading, disabled: !ready, loading: complete.isPending };
  if (!isCompleted && isQuiz) {
    primary = quizResult
      ? { label: 'Try again', onClick: () => { setQuizResult(null); setQuizKey((key) => key + 1); }, disabled: noAttemptsLeft }
      : { label: 'Submit answers', form: FORM_ID, disabled: noAttemptsLeft, loading: complete.isPending };
  }
  if (!isCompleted && isReviewed) primary = { label: returned ? 'Hand in again' : 'Hand in work', form: FORM_ID, disabled: noAttemptsLeft, loading: complete.isPending };

  // The status line of the action bar.
  let status = null;
  if (reviewOnly) status = 'You completed this course. You are reviewing it.';
  else if (isCompleted) status = submission?.status === REVIEW_STATUS.PENDING ? 'Handed in. Your trainer reviews it; you can go on.' : 'Completed.';
  else if (noAttemptsLeft) status = 'No attempts left. Ask your trainer for another attempt.';
  else if (quizResult) status = `You scored ${quizResult.score}%. You need ${activity.passPercent}% to pass.`;

  // The next item: open when this one is done.
  const nextId = data.position.nextId;
  const next = nextId ? { to: `/courses/${courseId}/learn/${nextId}`, label: 'Next lesson' } : { to: `/courses/${courseId}`, label: 'Finish course' };
  const nextEnabled = isCompleted && !(saved?.courseCompleted);

  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      <title>{`${activity.title} | SkillForge`}</title>

      {/* Where the trainee is: course, module, item (ivory on the still deep green). */}
      <nav aria-label="Breadcrumb" className="mb-5 text-sm">
        <ol className="flex flex-wrap items-center gap-1.5 text-ivory-50/70">
          <li><Link to="/path" className="rounded font-medium text-ivory-50/85 hover:text-gold-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">My path</Link></li>
          <li aria-hidden="true"><ChevronRight className="size-3.5" /></li>
          <li><Link to={`/courses/${courseId}`} className="rounded font-medium text-ivory-50/85 hover:text-gold-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">{learning.course.title}</Link></li>
          {data.chapter && (
            <>
              <li aria-hidden="true"><ChevronRight className="size-3.5" /></li>
              <li>{data.chapter.title}</li>
            </>
          )}
        </ol>
      </nav>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <article className="min-w-0">
          {/* The title, on the still deep green: the kind, the place in the course and the time. */}
          <header>
            <div className="flex flex-wrap items-center gap-2">
              {/* Solid badges on the dark title area: soft gold for a final item, soft sage for the rest (high contrast). */}
              <Badge variant={activity.isFinal ? 'success' : 'brand'} className={activity.isFinal ? 'bg-gold-200 text-forest-950' : 'bg-forest-100 text-forest-900'}>{activity.isFinal ? `Final ${ACTIVITY_TYPE_LABELS[activity.type].toLowerCase()}` : ACTIVITY_TYPE_LABELS[activity.type]}</Badge>
              <span className="text-xs text-ivory-50/70">Item {data.position.index} of {data.position.total} · {activity.minutes} min</span>
              {/* The "Completed" badge in solid soft gold with dark text, so it reads well on the deep green. */}
              {isCompleted && <Badge variant="success" className="bg-gold-200 text-forest-950">Completed</Badge>}
            </div>
            <h1 className="grove-display mt-3 text-3xl text-ivory-50 sm:text-4xl">{activity.title}</h1>
          </header>

          <div className="mt-6 flex flex-col gap-4">
            {/* The course is complete: said clearly, with the way to the path. */}
            {saved?.courseCompleted && (
              <CourseDone title={learning.course.title} />
            )}
            {saved && !saved.courseCompleted && saved.learning?.progress.awaitingReview && (
              <Alert variant="info" title="Everything is handed in">Your trainer reviews your work. The course is completed when all of it passes.</Alert>
            )}

            {isReading && (
              <>
                {/* 1. What you will learn. */}
                <Block title="What you will learn">
                  <p className="flex items-start gap-2 text-[0.9375rem] leading-relaxed text-slate-700">
                    <Sparkles className="mt-1 size-4 shrink-0 text-gold-700" aria-hidden="true" />
                    <span>{activity.intro || activity.description || `This ${ACTIVITY_TYPE_LABELS[activity.type].toLowerCase()} covers “${activity.title}”.`}</span>
                  </p>
                  {activity.instructions && <p className="mt-3 rounded-xl border-l-2 border-gold-500 bg-ivory-50 px-4 py-2.5 text-sm text-slate-700">{activity.instructions}</p>}
                </Block>
                {/* 2. The video (nothing when there is none). */}
                <VideoBlock activity={activity} onStart={startVideo} onPlayingChange={reportPlaying} />
                {/* 3. The reading text (a video lesson shows its key points). */}
                {(activity.content?.length > 0 || (activity.type === ACTIVITY_TYPES.VIDEO && activity.keyPoints?.length > 0)) && (
                  <Block title={activity.type === ACTIVITY_TYPES.VIDEO ? 'Key points' : 'Reading'}>
                    {activity.type === ACTIVITY_TYPES.VIDEO ? (
                      <ol className="list-decimal space-y-1 pl-5 text-[0.9375rem] leading-relaxed text-slate-700">
                        {activity.keyPoints.map((point) => <li key={point}>{point}</li>)}
                      </ol>
                    ) : (
                      <div className="flex max-w-prose flex-col gap-3 text-[0.9375rem] leading-relaxed text-slate-700">
                        {activity.content.map((paragraph) => <p key={paragraph.slice(0, 48)}>{paragraph}</p>)}
                      </div>
                    )}
                    {/* The end marker: in view means "read to the end". */}
                    <div ref={setEndMarker} className="h-px" aria-hidden="true" />
                  </Block>
                )}
              </>
            )}

            {(isQuiz || isReviewed) && (
              <>
                {activity.description && <p className="max-w-3xl text-[0.9375rem] leading-7 text-ivory-50/80">{activity.description}</p>}
                <AssessmentFacts activity={activity} attempts={attempts} />
                {activity.instructions && (
                  <Block title="Instructions"><p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-slate-700">{activity.instructions}</p></Block>
                )}
              </>
            )}

            {isQuiz && (
              <>
                {data.lastAttempt && !quizResult && !isCompleted && (
                  <Alert variant="warning" title={`Last try: ${data.lastAttempt.score}%`}>You need {activity.passPercent}% to pass.</Alert>
                )}
                {isCompleted ? (
                  <Alert variant="success" title="Quiz passed">
                    {quizScore !== null ? `Your score: ${quizScore}%.` : 'You passed this quiz.'}
                    {submission?.status === REVIEW_STATUS.PENDING && ' Your trainer marks the written answers.'}
                  </Alert>
                ) : (
                  <QuizForm key={quizKey} formId={FORM_ID} questions={activity.questions} result={quizResult} disabled={Boolean(quizResult) || noAttemptsLeft || complete.isPending} onSubmit={(evidence) => complete.mutateAsync(evidence)} />
                )}
              </>
            )}

            {isReviewed && (
              <>
                <Block title="The task"><p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-slate-700">{activity.prompt}</p></Block>
                {/* The newest hand-in: its status, marks and the trainer's feedback. */}
                {submission && (
                  <section aria-labelledby="hand-in-status" className="rounded-2xl border border-line bg-white p-5 sm:p-6">
                    <h2 id="hand-in-status" className="flex flex-wrap items-center gap-2 text-xl">
                      {submission.status === REVIEW_STATUS.PENDING ? <Hourglass className="size-5 text-gold-700" aria-hidden="true" /> : submission.status === REVIEW_STATUS.RETURNED ? <Undo2 className="size-5 text-amber-700" aria-hidden="true" /> : <BookOpen className="size-5 text-forest-700" aria-hidden="true" />}
                      Your hand-in (attempt {submission.attempt}): {REVIEW_STATUS_LABELS[submission.status]}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">Handed in {formatDate(submission.submittedAt)}{submission.reviewedAt ? ` · reviewed ${formatDate(submission.reviewedAt)}` : ''}</p>
                    {submission.marks !== null && submission.marks !== undefined && <p className="mt-2 text-sm font-medium text-slate-900">Score: {submission.marks} of {submission.maxMarks}</p>}
                    {submission.feedback && <p className="mt-3 rounded-xl border-l-2 border-gold-500 bg-ivory-50 px-4 py-2.5 text-sm whitespace-pre-line text-slate-700"><span className="font-medium">Feedback: </span>{submission.feedback}</p>}
                  </section>
                )}
                {!isCompleted && !noAttemptsLeft && <HandInForm key={submission?.id ?? 'first'} formId={FORM_ID} formats={activity.formats} disabled={complete.isPending} onSubmit={(evidence) => complete.mutateAsync(evidence)} />}
              </>
            )}

            {/* 4. The PDFs and materials. */}
            <MaterialsBlock materials={activity.materials} />

            {/* A refusal of the service for a lesson or a video (quiz and hand-in errors show on their forms). */}
            {isReading && complete.isError && (
              <Alert variant="error" title="Not complete yet"><TriangleAlert className="mr-1 inline size-4" aria-hidden="true" />{complete.error.message}</Alert>
            )}
          </div>

          {/* 5. The action bar, always at the bottom. */}
          <LessonActionBar courseId={courseId} checks={checks} status={status} primary={primary} next={next} nextEnabled={nextEnabled} />
        </article>

        {/* The course outline next to the lesson (under it on small screens). */}
        <aside className="toon-panel h-fit p-4 lg:sticky lg:top-6" aria-label="Course contents">
          <p className="grove-eyebrow px-1 pt-1">Course contents</p>
          <p className="px-1 pt-1 pb-3 font-serif text-lg text-forest-900">{learning.course.title}</p>
          <CourseOutlineList courseId={courseId} learning={learning} activeId={activityId} />
        </aside>
      </div>
    </div>
  );
}
