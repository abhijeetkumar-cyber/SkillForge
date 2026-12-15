// useState keeps the completion message.
import { useCallback, useState } from 'react';
// Link opens a page; Navigate sends staff to their own home page.
import { Link, Navigate } from 'react-router';
// useQuery loads the path from the service.
import { useQuery } from '@tanstack/react-query';
// Icons.
import { ArrowRight, Award, Route, Target } from 'lucide-react';
// The forest trail of the path.
import ForestPathMap from '@/components/forestPath/ForestPathMap';
// The page title over the forest.
import GroveHeader from '@/components/grove/GroveHeader';
// UI kit parts.
import { Alert, Button, EmptyState, ProgressBar, Spinner, buttonClasses } from '@/components/ui';
// The role values and the home page of each role.
import { ROLES } from '@/constants/roles';
import { homePathOf } from '@/constants/portal';
// The login session.
import { useAuth } from '@/hooks/useAuth';
// Glide the forest camera to the path's place.
import useWorldStation from '@/hooks/useWorldStation';
// The cache keys.
import { queryKeys } from '@/lib/queryClient';
// The trainee's own path.
import { getMyPath } from '@/services/trainingPathService';

/**
 * /path: the trainee's learning path, a forest journey from the first course at the top to the last at
 * the bottom. Every course is a milestone: completed (gold), current (emerald), upcoming (sage), locked
 * (with the courses that open it) or awaiting assessment. When the service has saved a course completion
 * since the last visit, the gold grows along the trail to the course that opens, and the page says so in
 * words. Staff do not have a path: they go to their workspace.
 */
export default function MyPathPage() {
  useWorldStation('path');
  const { user } = useAuth();
  const isTrainee = user?.role === ROLES.EMPLOYEE;
  const query = useQuery({ queryKey: queryKeys.myPath, queryFn: getMyPath, enabled: isTrainee });
  // The completion message of the gold trail: { completed, next }.
  const [celebration, setCelebration] = useState(null);
  // useCallback keeps the same function, so the map sends the message only once.
  const handleCelebrate = useCallback((value) => setCelebration(value), []);

  // Staff manage paths in the workspace; they have none of their own.
  if (!isTrainee) return <Navigate to={homePathOf(user)} replace />;

  const path = query.data;
  const percent = path && path.total > 0 ? Math.round((path.completedCount / path.total) * 100) : 0;

  return (
    <div className="world-page container-page pt-6 lg:pt-10">
      <title>My learning path | SkillForge</title>

      <GroveHeader
        eyebrow="My learning path"
        title={path?.name || 'Your learning path'}
        description={path?.description || 'Your courses in order, from the top to the bottom. Finish one to open the next.'}
        actions={
          path?.current && (
            // whitespace-normal: a long course title wraps, so the button fits a 360px screen.
            <Link to={`/courses/${path.current.course.id}`} className={buttonClasses({ variant: 'game', className: 'max-w-full whitespace-normal text-left' })}>
              Continue “{path.current.course.title}” <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </Link>
          )
        }
      >
        {path && path.total > 0 && (
          <div className="max-w-md">
            <ProgressBar tone="dark" variant="success" value={path.completedCount} max={path.total} label={`${path.completedCount} of ${path.total} courses completed`} showValue />
          </div>
        )}
      </GroveHeader>

      {query.isPending && (
        <div className="toon-panel mt-8 grid place-items-center p-10">
          <Spinner label="Loading your path" />
        </div>
      )}
      {query.isError && (
        <Alert variant="error" title="Your path could not be loaded" className="mt-8">
          {query.error.message}
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
        </Alert>
      )}

      {path && path.total === 0 && (
        <div className="toon-panel mt-8 p-6">
          <EmptyState icon={Route} title="No courses on your path yet" description="Your manager or trainer adds courses to your path. They appear here in order." />
        </div>
      )}

      {path && path.total > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            {/* The completion message: said in words, with or without the animation. */}
            <div aria-live="polite">
              {celebration?.completed && (
                <div className="toon-panel flex items-start gap-4 p-5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-500 text-forest-950" aria-hidden="true">
                    <Award className="size-5" />
                  </span>
                  <div>
                    <p className="font-serif text-xl text-forest-900">Course completed: {celebration.completed.title}</p>
                    <p className="mt-1 text-sm text-slate-700">
                      {celebration.next ? (
                        <>Your snake ate the golden apple and grew, and the trail is gold up to here. <Link to={`/courses/${celebration.next.id}`} className="font-medium text-forest-700 underline decoration-gold-500/60 underline-offset-4">{celebration.next.title}</Link> is open now.</>
                      ) : (
                        'Your snake ate the golden apple and the trail is gold to the end. You finished every course on your path.'
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* The forest journey on a deep green floor with a faint light from the top. */}
            <section aria-labelledby="path-map-title" className="overflow-hidden rounded-3xl border border-gold-500/20 bg-[radial-gradient(90%_40%_at_50%_0%,color-mix(in_oklab,var(--color-forest-700)_35%,transparent),transparent_70%),linear-gradient(var(--sf-floor-top),var(--sf-floor-bottom))] px-2 py-6 shadow-[0_30px_60px_-34px_rgb(0_0_0/0.8)] sm:px-4">
              <h2 id="path-map-title" className="sr-only">Path map</h2>
              <ForestPathMap items={path.items} storageKey={user.id} onCelebrate={handleCelebrate} />
            </section>
          </div>

          {/* The side notes: progress and the goals of the path. */}
          <aside className="space-y-4">
            <section className="toon-panel p-5 sm:p-6" aria-labelledby="path-progress-title">
              <p className="grove-eyebrow">Progress</p>
              <h2 id="path-progress-title" className="sr-only">Progress</h2>
              <p className="mt-2 font-serif text-5xl text-forest-900 tabular-nums">{percent}%</p>
              <p className="mt-1 text-sm text-slate-600">{path.completedCount} of {path.total} courses completed</p>
              {path.current ? (
                <p className="mt-4 border-t border-line pt-4 text-sm text-slate-700">Now: <Link to={`/courses/${path.current.course.id}`} className="font-medium text-forest-700 underline decoration-gold-500/60 underline-offset-4">{path.current.course.title}</Link></p>
              ) : (
                <p className="mt-4 border-t border-line pt-4 text-sm font-medium text-gold-700">Every course is completed.</p>
              )}
              {/* The key of the trail colours. */}
              <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-xs text-slate-600" aria-label="Trail colours">
                <li className="flex items-center gap-2"><span className="h-1 w-6 rounded-full bg-gold-500" aria-hidden="true" /> Completed</li>
                <li className="flex items-center gap-2"><span className="h-1 w-6 rounded-full bg-forest-700" aria-hidden="true" /> Current course</li>
                <li className="flex items-center gap-2"><span className="h-px w-6 border-t-2 border-dashed border-grass-300" aria-hidden="true" /> Upcoming</li>
              </ul>
            </section>
            {path.goals.length > 0 && (
              <section className="toon-panel p-5 sm:p-6" aria-labelledby="path-goals-title">
                <h2 id="path-goals-title" className="flex items-center gap-2 text-xl">
                  <Target className="size-5 text-gold-700" aria-hidden="true" /> Goals
                </h2>
                <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700 marker:text-gold-500">
                  {path.goals.map((goal) => <li key={goal}>{goal}</li>)}
                </ul>
              </section>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
