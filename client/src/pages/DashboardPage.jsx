// Link opens a page; Navigate sends staff to their workspace.
import { Link, Navigate } from 'react-router';
// useQuery loads the dashboard.
import { useQuery } from '@tanstack/react-query';
// Icons.
import {
  ArrowRight,
  Award,
  CalendarClock,
  Check,
  CircleCheck,
  Clock,
  Hourglass,
  Lock,
  PenLine,
  Route,
  Send,
  Sparkles,
  Undo2,
  UserRound,
} from 'lucide-react';
// The activity icons.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
// The page title over the forest, and the scroll entrance of the sections.
import GroveHeader from '@/components/grove/GroveHeader';
import Reveal from '@/components/grove/Reveal';
// The trainee's personal resources (PDFs, videos and links from staff).
import PersonalResources from '@/components/resources/PersonalResources';
// UI kit parts.
import { Alert, Badge, Button, EmptyState, ProgressBar, Spinner, buttonClasses } from '@/components/ui';
// The role values and the home page of each role.
import { ROLES } from '@/constants/roles';
import { homePathOf } from '@/constants/portal';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// Glide the forest camera to the dashboard's place.
import useWorldStation from '@/hooks/useWorldStation';
// cn joins class names; the date texts.
import { cn } from '@/lib/cn';
import { formatDate, formatRelative } from '@/lib/dates';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The trainee dashboard.
import { getMyLearningHome } from '@/services/learnerHomeService';

// The marker of each path state: gold for completed, emerald for the current course, sage for the rest.
const STATE_DOTS = {
  completed: 'bg-gold-500 text-forest-950',
  current: 'bg-forest-700 text-white shadow-[0_0_0_4px_color-mix(in_oklab,var(--color-forest-700)_18%,transparent)]',
  open: 'bg-forest-100 text-forest-700',
  locked: 'bg-slate-100 text-slate-500',
};
// The words of each path state.
const STATE_WORDS = { completed: 'Completed', current: 'Now', open: 'Up next', locked: 'Locked' };

// The look and words of each recent activity kind. tone: the dot colour (gold for finished work).
const ACTIVITY_EVENTS = {
  completed: { icon: Check, tone: 'bg-gold-500 text-forest-950', verb: (event) => `Completed ${event.typeLabel.toLowerCase()}` },
  submitted: { icon: Send, tone: 'bg-forest-700 text-white', verb: (event) => `Handed in ${event.typeLabel.toLowerCase()}` },
  passed: { icon: CircleCheck, tone: 'bg-gold-500 text-forest-950', verb: () => 'Passed by your trainer' },
  returned: { icon: Undo2, tone: 'bg-amber-100 text-amber-900', verb: () => 'Returned for changes' },
  courseCompleted: { icon: Award, tone: 'bg-gold-500 text-forest-950', verb: () => 'Course completed' },
  assigned: { icon: Sparkles, tone: 'bg-forest-100 text-forest-700', verb: (event) => (event.by ? `New course from ${event.by}` : 'New course on your path') },
};

/** "Good morning" / "Good afternoon" / "Good evening" for the hour now. */
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** "45 min" or "2 h 10 min". */
function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** One dashboard section: an ivory panel with a small gold label, a serif title and an optional link. */
function Section({ id, eyebrow, title, action, children, className, delay = 0 }) {
  return (
    <Reveal as="section" delay={delay} aria-labelledby={id} className={cn('toon-panel flex flex-col p-5 sm:p-6', className)}>
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          {eyebrow && <p className="grove-eyebrow">{eyebrow}</p>}
          <h2 id={id} className="mt-1 text-xl">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </Reveal>
  );
}

/** The small "Open" link in a section corner. */
function SectionLink({ to, children }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-1 rounded text-sm font-medium text-forest-700 hover:text-forest-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
      {children}
      <ArrowRight className="size-3.5 transition-transform duration-200 ease-out-strong group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
    </Link>
  );
}

/** A short line for an empty list. */
function Empty({ children }) {
  return <p className="rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm text-slate-600">{children}</p>;
}

/** Pine shapes in the corner of the Continue card (decoration, the landing forest in outline). */
function PineArt() {
  return (
    <svg viewBox="0 0 240 160" className="pointer-events-none absolute -right-6 bottom-0 h-40 w-60 text-forest-700/45" aria-hidden="true">
      <path d="M40 160 L70 70 L100 160 Z M90 160 L130 40 L170 160 Z M150 160 L185 80 L220 160 Z" fill="currentColor" />
      <path d="M130 40 L130 160" className="stroke-gold-500/35" strokeWidth="1" />
    </svg>
  );
}

/** The big "Continue learning" card: the current course, its next item and where the trainee stopped. */
function ContinueCard({ item }) {
  if (!item) {
    return (
      <Reveal as="section" aria-labelledby="continue-title" className="relative overflow-hidden rounded-3xl border border-gold-500/25 bg-forest-900 p-6 text-ivory-50 shadow-[0_30px_60px_-34px_rgb(0_0_0/0.7)] sm:p-8">
        <PineArt />
        <p className="font-sans text-[0.6875rem] font-semibold tracking-[0.2em] text-gold-200 uppercase">Continue learning</p>
        <h2 id="continue-title" className="mt-2 text-3xl text-ivory-50">You are up to date</h2>
        <p className="relative mt-2 max-w-md text-ivory-50/75">Every course on your path is completed. New courses appear on your path when your manager or trainer adds them.</p>
        <Link to="/path" className={buttonClasses({ variant: 'game', className: 'relative mt-6' })}><Route className="size-4" aria-hidden="true" /> See my path</Link>
      </Reveal>
    );
  }
  const Icon = item.next ? ACTIVITY_ICONS[item.next.type] : Hourglass;
  return (
    <Reveal as="section" aria-labelledby="continue-title" className="relative flex h-full flex-col overflow-hidden rounded-3xl border border-gold-500/25 bg-forest-900 p-6 text-ivory-50 shadow-[0_30px_60px_-34px_rgb(0_0_0/0.7)] sm:p-8">
      <PineArt />
      <p className="font-sans text-[0.6875rem] font-semibold tracking-[0.2em] text-gold-200 uppercase">Continue learning</p>
      <h2 id="continue-title" className="mt-2 max-w-xl text-3xl break-words text-ivory-50 sm:text-4xl">{item.course.title}</h2>
      {/* The trainer and the time left (only when the course gives planned times). */}
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ivory-50/70">
        {item.course.trainer && <span className="inline-flex items-center gap-1.5"><UserRound className="size-4" aria-hidden="true" /> {item.course.trainer.name}</span>}
        {item.remainingMinutes != null && <span className="inline-flex items-center gap-1.5"><Clock className="size-4" aria-hidden="true" /> About {formatMinutes(item.remainingMinutes)} left</span>}
      </p>

      {/* The next item: its module and title. */}
      <div className="relative mt-6 flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-500/15 text-gold-200" aria-hidden="true"><Icon className="size-5" /></span>
        <div className="min-w-0">
          {item.next ? (
            <>
              <p className="text-xs text-ivory-50/65">
                {item.next.chapterTitle ? `${item.next.chapterTitle} · ` : ''}Next: {item.next.isFinal ? `final ${item.next.typeLabel.toLowerCase()}` : item.next.typeLabel.toLowerCase()} · {item.next.minutes} min
              </p>
              <p className="mt-0.5 font-medium break-words text-ivory-50">{item.next.title}</p>
            </>
          ) : (
            <>
              <p className="text-xs text-ivory-50/65">Waiting for review</p>
              <p className="mt-0.5 font-medium text-ivory-50">Everything is handed in. Your trainer reviews your work.</p>
            </>
          )}
        </div>
      </div>

      {/* The progress of the course and where the trainee stopped. */}
      <div className="relative mt-5 max-w-lg">
        <ProgressBar tone="dark" value={item.doneCount} max={item.total} label={`${item.doneCount} of ${item.total} items done`} showValue />
        {item.lastPosition && (
          <p className="mt-2 text-xs text-ivory-50/60">Last: {item.lastPosition.title} · {formatRelative(item.lastPosition.at)}</p>
        )}
      </div>

      <div className="relative mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-6">
        {item.next ? (
          <Link to={`/courses/${item.course.id}/learn/${item.next.id}`} className={buttonClasses({ variant: 'game', size: 'lg' })}>
            {item.doneCount > 0 ? 'Resume' : 'Start'} learning <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : (
          <Link to={`/courses/${item.course.id}`} className={buttonClasses({ variant: 'game', size: 'lg' })}>Open course</Link>
        )}
        {item.dueDate && (
          <p className={cn('flex items-center gap-1.5 text-sm', item.isOverdue ? 'font-medium text-[#f3b9a8]' : 'text-ivory-50/70')}>
            <CalendarClock className="size-4" aria-hidden="true" /> {item.isOverdue ? 'Overdue: was due' : 'Due'} {formatDate(item.dueDate)}
          </p>
        )}
      </div>
    </Reveal>
  );
}

/** The overview: six real numbers of the trainee's training. */
function Overview({ counts, percent }) {
  const tiles = [
    { label: 'Enrolled courses', value: counts.enrolled },
    { label: 'In progress', value: counts.inProgress },
    { label: 'Completed', value: counts.completed, gold: true },
    { label: 'Assignments to hand in', value: counts.pendingAssignments },
    { label: 'Quizzes ahead', value: counts.upcomingAssessments },
    { label: 'Overall progress', value: `${percent}%`, gold: true },
  ];
  return (
    <Section id="overview-title" eyebrow="At a glance" title="Your training" delay={0.08}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        {tiles.map((tile) => (
          <div key={tile.label} className="border-l border-line pl-3">
            <dt className="text-xs text-slate-600">{tile.label}</dt>
            {/* The number in the serif; completed numbers have a gold mark. */}
            <dd className="mt-1 flex items-center gap-2 font-serif text-3xl text-forest-900 tabular-nums">
              {tile.value}
              {tile.gold && <span className="size-1.5 rounded-full bg-gold-500" aria-hidden="true" />}
            </dd>
          </div>
        ))}
      </dl>
      {counts.awaitingReview > 0 && (
        <p className="mt-5 flex items-center gap-1.5 text-sm text-slate-600"><Hourglass className="size-4 text-gold-700" aria-hidden="true" /> {counts.awaitingReview} handed in, waiting for review</p>
      )}
    </Section>
  );
}

/** The recent activity: a timeline of saved events, newest at the top. Each row comes in as it scrolls into view. */
function ActivityTimeline({ events }) {
  return (
    <Section id="activity-title" eyebrow="Recent activity" title="What you did lately" className="lg:col-span-2">
      {events.length === 0 ? (
        <Empty>Your activity appears here as you learn.</Empty>
      ) : (
        <ol className="relative">
          {/* The line that joins the events, top to bottom. */}
          <span className="absolute top-2 bottom-2 left-[0.9375rem] w-px bg-line" aria-hidden="true" />
          {events.map((event, index) => {
            const look = ACTIVITY_EVENTS[event.kind];
            const Icon = look.icon;
            const href = event.activityId ? `/courses/${event.courseId}/learn/${event.activityId}` : `/courses/${event.courseId}`;
            return (
              <Reveal as="li" key={event.id} delay={Math.min(index, 6) * 0.05} className="relative flex gap-4 pb-4 last:pb-0">
                <span className={cn('relative grid size-8 shrink-0 place-items-center rounded-full', look.tone)} aria-hidden="true"><Icon className="size-4" /></span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-xs text-slate-600">{look.verb(event)}{event.score != null ? ` · ${event.score}%` : ''}</p>
                  <Link to={href} className="block rounded font-medium break-words text-slate-900 hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
                    {event.title}
                  </Link>
                  {event.activityId && <p className="text-xs break-words text-slate-500">{event.courseTitle}</p>}
                </div>
                <time dateTime={event.at} className="shrink-0 pt-0.5 text-xs text-slate-500">{formatRelative(event.at)}</time>
              </Reveal>
            );
          })}
        </ol>
      )}
    </Section>
  );
}

/** The learning path in short: every course, top to bottom, gold when completed, emerald for the current one. */
function PathSummary({ path }) {
  return (
    <Section id="path-title" eyebrow="Learning path" title={path.name || 'My learning path'} action={<SectionLink to="/path">Open</SectionLink>} className="lg:row-span-2" delay={0.08}>
      {path.total === 0 ? (
        <EmptyState icon={Route} title="No courses yet" description="Your manager or trainer adds courses to your path." />
      ) : (
        <>
          <ProgressBar size="sm" value={path.completedCount} max={path.total} label={`${path.completedCount} of ${path.total} courses completed`} variant="success" />
          <ol className="mt-5 flex flex-col">
            {path.items.map((item, index) => (
              <li key={item.course.id} className="relative flex gap-3 pb-4 last:pb-0">
                {/* The line to the next course: gold after a completed course, a quiet line otherwise. */}
                {index < path.items.length - 1 && (
                  <span className={cn('absolute top-7 bottom-0 left-[0.6875rem] w-px', item.state === 'completed' ? 'bg-gold-500/70' : 'bg-line')} aria-hidden="true" />
                )}
                <span className={cn('relative mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-semibold', STATE_DOTS[item.state])} aria-hidden="true">
                  {item.state === 'completed' ? <Check className="size-3.5" /> : item.state === 'locked' ? <Lock className="size-3" /> : item.awaitingReview ? <Hourglass className="size-3" /> : item.position}
                </span>
                <span className="min-w-0 flex-1">
                  {item.state === 'locked' ? (
                    <span className="block text-sm font-medium break-words text-slate-500">{item.course.title}</span>
                  ) : (
                    <Link to={`/courses/${item.course.id}`} className="block rounded text-sm font-medium break-words text-slate-900 hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">{item.course.title}</Link>
                  )}
                  <span className="block text-xs text-slate-600">
                    {item.awaitingReview && item.state !== 'completed' ? 'Waiting for review' : STATE_WORDS[item.state]}
                    {item.state !== 'completed' && item.state !== 'locked' ? ` · ${item.progressPercent}%` : ''}
                    {item.state === 'locked' && item.lockedBy.length > 0 ? ` · after ${item.lockedBy.map((course) => course.title).join(', ')}` : ''}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}

/** One row of a work list (a quiz or an assignment): its title, course and a link when it can open. */
function WorkRow({ row, extra }) {
  const Icon = ACTIVITY_ICONS[row.type] ?? PenLine;
  const content = (
    <>
      <Icon className="mt-0.5 size-4 shrink-0 text-forest-700" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium break-words text-slate-900">{row.isFinal ? `Final: ${row.title}` : row.title}</span>
        <span className="block text-xs text-slate-600">{row.courseTitle}{extra ? ` · ${extra}` : ''}</span>
      </span>
    </>
  );
  return row.ready ? (
    <Link to={`/courses/${row.courseId}/learn/${row.activityId}`} className="-mx-2 flex items-start gap-2.5 rounded-xl px-2 py-2 transition-colors duration-150 hover:bg-forest-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">{content}</Link>
  ) : (
    <div className="flex items-start gap-2.5 py-2">{content}</div>
  );
}

/** A small heading inside a section (Inter, for the three assignment lists). */
function ListHeading({ icon: Icon, children }) {
  return <h3 className="mb-1 flex items-center gap-1.5 font-display text-sm font-semibold text-slate-900"><Icon className="size-4 text-gold-700" aria-hidden="true" /> {children}</h3>;
}

/**
 * The trainee dashboard: the first page after sign in, an extension of the landing page.
 *   The forest hero: a personal welcome, the path in one line, the overall progress and the main action.
 *   Continue learning (the next item, where the trainee stopped) and the overview numbers.
 *   The recent activity and the learning path in short.
 *   What is due: deadlines, quizzes and assignments; then completed courses and personal resources.
 * Every number and row comes from the service (saved records only). Staff go to their own workspace.
 */
export default function DashboardPage() {
  useWorldStation('dashboard');
  const { user } = useAuth();
  const isTrainee = user?.role === ROLES.EMPLOYEE;
  const query = useQuery({ queryKey: queryKeys.learningHome, queryFn: getMyLearningHome, enabled: isTrainee });
  if (!isTrainee) return <Navigate to={homePathOf(user)} replace />;
  const data = query.data;
  const firstName = user?.name.split(' ')[0] ?? '';
  const assignments = data?.assignments;
  const next = data?.continueLearning?.next;

  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      <title>Dashboard | SkillForge</title>
      <GroveHeader
        eyebrow={greeting()}
        title={`Welcome back, ${firstName}`}
        description={data ? (data.path.total > 0 ? `You are on ${data.path.name || 'your learning path'}: ${data.path.completedCount} of ${data.path.total} courses completed.` : 'No courses on your path yet. Your manager or trainer adds them.') : 'Your training at a glance.'}
        actions={
          data?.continueLearning && next ? (
            <Link to={`/courses/${data.continueLearning.course.id}/learn/${next.id}`} className={buttonClasses({ variant: 'game' })}>
              Continue learning <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link to="/path" className="lux-btn-ghost min-h-11 px-5 text-sm"><Route className="size-4" aria-hidden="true" /> My learning path</Link>
          )
        }
      >
        {data && data.path.total > 0 && (
          <div className="max-w-md">
            <ProgressBar tone="dark" variant="success" value={data.path.completedCount} max={data.path.total} label="Overall progress" showValue />
          </div>
        )}
      </GroveHeader>

      {query.isPending && <div className="toon-panel mt-8 grid place-items-center p-10"><Spinner label="Loading your dashboard" /></div>}
      {query.isError && (
        <Alert variant="error" title="Your dashboard could not be loaded" className="mt-8">
          {query.error.message}
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
        </Alert>
      )}

      {data && (
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* What is next: the one main action, and the numbers beside it. */}
          <div className="lg:col-span-2">
            <ContinueCard item={data.continueLearning} />
          </div>
          <Overview counts={data.counts} percent={data.path.percent} />

          {/* What happened lately, and what the trainee is learning (top to bottom). */}
          <ActivityTimeline events={data.recentActivity} />
          <PathSummary path={data.path} />

          {/* What is due: dates, then quizzes, then assignments. */}
          <Section id="deadlines-title" eyebrow="Coming up" title="Deadlines">
            {data.deadlines.length === 0 ? (
              <Empty>No deadlines right now.</Empty>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.deadlines.map((row) => (
                  <li key={row.id} className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0">
                      <Link to={`/courses/${row.courseId}`} className="block rounded font-medium break-words text-slate-900 hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">{row.title}</Link>
                      <span className="block text-xs text-slate-600">{row.kind === 'course' ? 'Course' : row.courseTitle}</span>
                    </span>
                    <Badge variant={row.isOverdue ? 'danger' : 'neutral'}>{row.isOverdue ? 'Overdue' : formatDate(row.dueAt)}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="quizzes-title" eyebrow="Assessments" title="Quizzes to take" delay={0.08}>
            {data.quizzes.length === 0 ? (
              <Empty>No quizzes waiting.</Empty>
            ) : (
              <ul className="flex flex-col">
                {data.quizzes.map((row) => (
                  <li key={row.activityId}><WorkRow row={row} extra={row.ready ? `${row.questionCount} questions · ready` : `opens after ${row.opensAfter} more ${row.opensAfter === 1 ? 'item' : 'items'}`} /></li>
                ))}
              </ul>
            )}
          </Section>

          <Section id="assignments-title" eyebrow="Your work" title="Assignments" className="lg:col-span-2">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              <div>
                <ListHeading icon={PenLine}>To hand in</ListHeading>
                {assignments.toDo.length === 0 ? <Empty>Nothing to hand in.</Empty> : (
                  <ul>{assignments.toDo.map((row) => <li key={row.activityId}><WorkRow row={row} extra={row.ready ? 'ready' : `after ${row.opensAfter} more ${row.opensAfter === 1 ? 'item' : 'items'}`} /></li>)}</ul>
                )}
              </div>
              <div>
                <ListHeading icon={Hourglass}>Waiting for review</ListHeading>
                {assignments.awaitingReview.length === 0 ? <Empty>Nothing waiting.</Empty> : (
                  <ul className="flex flex-col gap-2 pt-1">
                    {assignments.awaitingReview.map((row) => (
                      <li key={row.id} className="text-sm"><span className="block font-medium break-words text-slate-900">{row.title}</span><span className="block text-xs text-slate-600">{row.courseTitle} · handed in {formatDate(row.submittedAt)}</span></li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <ListHeading icon={Undo2}>Returned to you</ListHeading>
                {assignments.returned.length === 0 ? <Empty>Nothing returned.</Empty> : (
                  <ul className="flex flex-col gap-1">
                    {assignments.returned.map((row) => (
                      <li key={row.id}>
                        <Link to={`/courses/${row.courseId}/learn/${row.activityId}`} className="-mx-2 block rounded-xl px-2 py-2 text-sm transition-colors duration-150 hover:bg-forest-100/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">
                          <span className="block font-medium break-words text-slate-900">{row.title}</span>
                          <span className="block text-xs text-slate-600">{row.courseTitle} · hand in again</span>
                          {row.feedback && <span className="mt-1 line-clamp-2 block border-l-2 border-gold-500/60 pl-2 text-xs text-slate-700 italic">“{row.feedback}”</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </Section>

          {/* What is done. */}
          <Section id="completed-title" eyebrow="Finished" title="Completed courses" delay={0.08}>
            {data.completedCourses.length === 0 ? (
              <Empty>Your completed courses appear here.</Empty>
            ) : (
              <ul className="flex flex-col gap-3">
                {data.completedCourses.map((row) => (
                  <li key={row.courseId} className="flex items-start gap-2.5 text-sm">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-gold-500 text-forest-950" aria-hidden="true"><Check className="size-3" /></span>
                    <span className="min-w-0">
                      <Link to={`/courses/${row.courseId}`} className="block rounded font-medium break-words text-slate-900 hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500">{row.title}</Link>
                      <span className="block text-xs text-slate-600">{row.completedAt ? formatDate(row.completedAt) : 'Completed'}{row.certificate ? ' · certificate' : ''}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* The extra resources a manager or trainer added (the newest four; the Resources page lists all). */}
          <Section id="resources-title" eyebrow="From your trainer and manager" title="Your resources" action={<SectionLink to="/resources">See all</SectionLink>} className="lg:col-span-3">
            <PersonalResources userId={user.id} limit={4} compact />
          </Section>
        </div>
      )}
    </div>
  );
}
