// Link opens a page without a full reload.
import { Link } from 'react-router';
// useQuery loads the dashboard from the service.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { Apple, Award, BookOpen, CalendarClock, Clock, Flame, Footprints, LayoutDashboard, Megaphone, Sparkles, TriangleAlert } from 'lucide-react';
// The 3D pathway of the learner's courses.
import CoursePathway from '@/components/pathway/CoursePathway';
// The world parts of the page: the title sign and the stat stickers.
import StatSticker from '@/components/world/StatSticker';
import WorldSignboard from '@/components/world/WorldSignboard';
// The activity icons.
import { ACTIVITY_ICONS, ACTIVITY_LOOKS } from '@/components/learning/learningIcons';
// UI kit parts.
import { Alert, Button, EmptyState, Spinner, buttonClasses } from '@/components/ui';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// Fly the world camera to the dashboard island.
import useWorldStation from '@/hooks/useWorldStation';
// Date text helpers.
import { formatDate, formatRelative } from '@/lib/dates';
// cn joins CSS class names.
import { cn } from '@/lib/cn';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The dashboard request.
import { getMyDashboard } from '@/services/courseService';

// The look of each notice tone: a paper colour and a pin colour.
const NOTICE_LOOKS = {
  danger: { paper: 'bg-red-100', pin: 'bg-red-500', Icon: TriangleAlert },
  warning: { paper: 'bg-sun-200', pin: 'bg-sun-500', Icon: CalendarClock },
  info: { paper: 'bg-sky-100', pin: 'bg-sky-500', Icon: Sparkles },
};

// The small tilt of each pinned note, so the board looks hand-made. Decoration only.
const NOTE_TILTS = ['-rotate-1', 'rotate-1', 'rotate-0', '-rotate-[0.5deg]', 'rotate-[0.75deg]'];

/** "Good morning" / "Good afternoon" / "Good evening" for the hour now. */
function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Minutes as "3 h 20 min" or "45 min". */
function hoursText(minutes) {
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** A course as a checkpoint of the pathway (the status comes from the service). */
function toCheckpoint(course) {
  const percent = course.enrollment?.progressPercent ?? 0;
  return {
    id: course.id,
    title: course.title,
    subtitle: course.pathStatus === 'completed' ? 'Completed' : `${percent}% · ${course.lessonCount} lessons`,
    status: course.pathStatus,
    to: `/courses/${course.id}`,
  };
}

/** A section of the dashboard: a paper panel with a title row. */
function Panel({ title, icon: Icon, children, className, action }) {
  return (
    <section className={cn('toon-panel flex flex-col p-5', className)} aria-labelledby={`panel-${title}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={`panel-${title}`} className="flex items-center gap-2 text-xl font-bold">
          <span className="grid size-8 place-items-center rounded-lg border-2 border-ink bg-sun-300" aria-hidden="true">
            <Icon className="size-4" />
          </span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The learner's dashboard: their home island in the world. The title sign greets them, the
 * stickers show their real numbers, the 3D pathway shows every enrolled course with the snake
 * at the current one, and the notice board, the activity trail and the "coming up" posts come
 * from real dates. Nothing here is decoration data: it all comes from getMyDashboard().
 */
export default function DashboardPage() {
  useWorldStation('dashboard');
  const { user } = useAuth();
  const query = useQuery({ queryKey: queryKeys.dashboard, queryFn: getMyDashboard });
  const data = query.data;
  // The current course: where the snake waits.
  const current = data?.courses.find((course) => course.pathStatus === 'current') ?? null;
  const firstName = user?.name.split(' ')[0] ?? '';

  return (
    <div className="world-page container-page pt-8">
      <title>Dashboard | SkillForge</title>

      <WorldSignboard
        icon={LayoutDashboard}
        eyebrow={greeting()}
        title={`Welcome back, ${firstName}`}
        description={
          current
            ? `Your snake is waiting at “${current.title}”. Finish it to grow and move on.`
            : 'Your training world. Every course you finish grows your snake.'
        }
        actions={
          <>
            {current && (
              <Link to={`/courses/${current.id}`} className={buttonClasses({ variant: 'primary' })}>
                <Footprints className="size-4" aria-hidden="true" /> Continue
              </Link>
            )}
            <Link to="/courses" className={buttonClasses({ variant: 'outline' })}>
              <BookOpen className="size-4" aria-hidden="true" /> All courses
            </Link>
          </>
        }
      />

      {/* Loading. */}
      {query.isPending && (
        <div className="toon-panel mt-6 grid place-items-center py-16">
          <Spinner size="lg" label="Loading your dashboard" />
        </div>
      )}

      {/* An error, with a retry. */}
      {query.isError && (
        <div className="toon-panel mt-6 flex flex-col gap-3 p-5">
          <Alert variant="error" title="Your dashboard could not load">
            {query.error.message}
          </Alert>
          <Button variant="outline" onClick={() => query.refetch()} className="self-start">
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          {/* The stats. grid-cols-1 below sm: the labels truncate, so the column must be able to narrow. */}
          <ul className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4" aria-label="Your numbers">
            <li>
              <StatSticker icon={Apple} tone="grass" value={`${data.summary.completed}/${data.summary.total}`} label="Courses completed" hint={`${data.summary.completionPercent}% of your training`} />
            </li>
            <li>
              <StatSticker icon={Flame} tone="sun" value={data.summary.inProgress} label="In progress" hint={`${data.summary.notStarted} not started`} />
            </li>
            <li>
              <StatSticker icon={Clock} tone="sky" value={hoursText(data.summary.learningMinutes)} label="Learning time" hint={`${data.xp} XP from checked work`} />
            </li>
            <li>
              <StatSticker
                icon={data.summary.overdue > 0 ? TriangleAlert : Award}
                tone={data.summary.overdue > 0 ? 'danger' : 'berry'}
                value={data.summary.overdue > 0 ? data.summary.overdue : data.summary.certificates.valid}
                label={data.summary.overdue > 0 ? 'Overdue' : 'Valid certificates'}
                hint={data.summary.overdue > 0 ? 'Finish these first' : `${data.summary.certificates.expiringSoon} expire soon`}
              />
            </li>
          </ul>

          {/* The pathway: the middle layer of the page, on its own floating island. */}
          <section className="toon-panel mt-6 overflow-hidden bg-sky-100/90" aria-labelledby="journey-title">
            <div className="flex flex-col gap-1 px-5 pt-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="journey-title" className="text-2xl font-bold">
                  Your learning journey
                </h2>
                <p className="text-sm text-slate-600">
                  Each checkpoint is one of your courses. The snake grows when the system records a finished course.
                </p>
              </div>
              <p className="toon-tag self-start sm:self-auto">
                {data.summary.completed} of {data.summary.total} done
              </p>
            </div>
            {data.courses.length > 0 ? (
              <CoursePathway checkpoints={data.courses.map(toCheckpoint)} storageKey={`${data.user.id}.dashboard`} label="Your course pathway" />
            ) : (
              <EmptyState className="m-5" icon={BookOpen} title="No courses yet" description="When a course is assigned to you, it appears here as a checkpoint." headingLevel={3} />
            )}
          </section>

          {/* The three boards: notices, the activity trail and what is coming up. */}
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* The notice board: real overdue, due soon, certificate and new course notices, pinned on cork. */}
            <Panel title="Notice board" icon={Megaphone} className="bg-wood-300">
              {data.notices.length === 0 ? (
                <p className="rounded-xl border-2 border-dashed border-ink/40 bg-paper/70 p-4 text-sm font-medium">Nothing pinned. You are all caught up.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.notices.slice(0, 5).map((notice, index) => {
                    const look = NOTICE_LOOKS[notice.tone];
                    return (
                      <li key={notice.id} className={cn('relative rounded-lg border-2 border-ink p-3 pt-4 shadow-[0_3px_0_0_var(--color-ink)]', look.paper, NOTE_TILTS[index % NOTE_TILTS.length])}>
                        {/* The pin. */}
                        <span className={cn('absolute -top-2 left-1/2 size-4 -translate-x-1/2 rounded-full border-2 border-ink', look.pin)} aria-hidden="true" />
                        <p className="flex items-center gap-1.5 font-display text-sm font-bold">
                          <look.Icon className="size-4" aria-hidden="true" />
                          {notice.title}
                        </p>
                        <p className="mt-0.5 text-sm">
                          <Link to={`/courses/${notice.courseId}`} className="focus-ring rounded underline decoration-ink/30 underline-offset-2 hover:decoration-ink">
                            {notice.text}
                          </Link>
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Panel>

            {/* The activity trail: the newest checked activities. */}
            <Panel title="Recent activity" icon={Footprints}>
              {data.recentActivity.length === 0 ? (
                <p className="text-sm text-slate-600">No finished activities yet. Open a course to start.</p>
              ) : (
                <ol className="relative flex flex-col gap-3 border-l-[3px] border-dashed border-ink/25 pl-5">
                  {data.recentActivity.map((entry) => {
                    const Icon = ACTIVITY_ICONS[entry.activity.type] ?? BookOpen;
                    const look = ACTIVITY_LOOKS[entry.activity.type];
                    return (
                      <li key={entry.id} className="relative">
                        {/* The footprint on the trail. */}
                        <span className={cn('absolute top-0.5 -left-[2.05rem] grid size-6 place-items-center rounded-full border-2 border-ink', look?.chip ?? 'bg-paper')} aria-hidden="true">
                          <Icon className="size-3" />
                        </span>
                        <p className="truncate text-sm font-semibold text-ink">{entry.activity.title}</p>
                        <p className="truncate text-xs text-slate-600">
                          <Link to={`/courses/${entry.course.id}`} className="focus-ring rounded hover:underline">
                            {entry.course.title}
                          </Link>
                          {' · '}
                          {formatRelative(entry.completedAt)}
                          {entry.score !== null && ` · ${entry.score}%`}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </Panel>

            {/* Coming up: the nearest due dates, like signposts. */}
            <Panel title="Coming up" icon={CalendarClock}>
              {data.comingUp.length === 0 ? (
                <p className="text-sm text-slate-600">No due dates ahead.</p>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {data.comingUp.map((item) => (
                    <li key={item.id}>
                      <Link
                        to={`/courses/${item.course.id}`}
                        className="focus-ring card-lift flex items-center gap-3 rounded-xl border-2 border-ink bg-paper p-2.5 shadow-[0_3px_0_0_var(--color-ink)]"
                      >
                        {/* The date block, like a tear-off calendar page. */}
                        <span
                          className={cn(
                            'grid w-12 shrink-0 place-items-center rounded-lg border-2 border-ink py-1 font-display leading-none',
                            item.isOverdue ? 'bg-red-200' : item.isDueSoon ? 'bg-sun-300' : 'bg-grass-100',
                          )}
                        >
                          <span className="text-lg font-bold">{new Date(item.dueAt).getDate()}</span>
                          <span className="text-[0.625rem] font-semibold uppercase">{formatDate(item.dueAt).split(' ')[1]}</span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-ink">{item.course.title}</span>
                          <span className="block text-xs text-slate-600">
                            {item.isOverdue ? 'Overdue' : `Due ${formatRelative(item.dueAt)}`} · {item.progressPercent}% done
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
