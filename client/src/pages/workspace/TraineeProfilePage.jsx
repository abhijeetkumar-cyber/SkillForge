// useState keeps the open dialog.
import { useState } from 'react';
// Link opens other pages; useParams reads the trainee id; useSearchParams keeps the open tab.
import { Link, useParams, useSearchParams } from 'react-router';
// useQuery loads each part of the profile; useMutation gives another attempt.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { BookPlus, ClipboardCheck, FilePlus, Lock, Route, UserCog } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, StaffButton, StaffTabs, StatCard, Tag, staffButtonClasses, staffToast, table } from '@/components/staff';
// The dialogs of the profile actions.
import AddCourseDialog from '@/components/workspace/AddCourseDialog';
import AssignTrainerDialog from '@/components/workspace/AssignTrainerDialog';
import TraineeResourceDialog from '@/components/workspace/TraineeResourceDialog';
import TraineeResourceTable from '@/components/workspace/TraineeResourceTable';
// Words of the statuses.
import { ASSIGNMENT_PRIORITY_LABELS, REVIEW_STATUS, REVIEW_STATUS_LABELS } from '@/constants/courses';
import { ROLE_LABELS, ROLES } from '@/constants/roles';
import { ENROLLMENT_STATUS, ENROLLMENT_STATUS_LABELS } from '@/constants/training';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The services of each part.
import { grantExtraAttempt, listLockedAssessments } from '@/services/attemptGrantService';
import { getUserProfile } from '@/services/profileService';
import { listSubmissions } from '@/services/submissionService';
import { getTraineeActivity } from '@/services/supervisionService';
import { listTraineeResources } from '@/services/traineeResourceService';
import { getTraineeWorkspaceInfo } from '@/services/workspaceService';

// The tabs of the profile, in order.
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'courses', label: 'Courses' },
  { id: 'path', label: 'Learning path' },
  { id: 'resources', label: 'Resources' },
  { id: 'assessments', label: 'Assessments' },
  { id: 'activity', label: 'Activity' },
];

// The words and tones of a path item state.
const PATH_STATES = {
  completed: { label: 'Completed', tone: 'blue' },
  current: { label: 'Current', tone: 'green' },
  open: { label: 'Open', tone: 'neutral' },
  locked: { label: 'Locked', tone: 'amber' },
};
const REVIEW_TONES = { [REVIEW_STATUS.PENDING]: 'amber', [REVIEW_STATUS.PASSED]: 'green', [REVIEW_STATUS.RETURNED]: 'red' };

/**
 * One trainee's profile in the workspace (/workspace/trainees/:userId?tab=...): the header with the
 * actions the viewer may use (trainer, add course, add resource, edit path), and six tabs:
 * Overview, Courses, Learning path, Resources, Assessments, Activity. Staff profiles show the overview only.
 */
export default function TraineeProfilePage() {
  const { userId } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((item) => item.id === params.get('tab')) ? params.get('tab') : 'overview';
  // The open dialog: 'trainer' | 'course' | 'resource' | null.
  const [dialog, setDialog] = useState(null);
  const profile = useQuery({ queryKey: wsKeys.profile(userId), queryFn: () => getUserProfile(userId) });
  const info = useQuery({ queryKey: [...wsKeys.profile(userId), 'workspace'], queryFn: () => getTraineeWorkspaceInfo(userId) });
  // The trainee's work that waits for a review (the server marks each row the viewer may review with canReview).
  const pending = useQuery({ queryKey: wsKeys.submissions({ traineeId: userId, status: REVIEW_STATUS.PENDING }), queryFn: () => listSubmissions({ traineeId: userId, status: REVIEW_STATUS.PENDING }) });

  /** Open a tab; the address keeps it (replace: no history entry per tab). */
  function openTab(id) {
    const next = new URLSearchParams(params);
    if (id === 'overview') next.delete('tab');
    else next.set('tab', id);
    setParams(next, { replace: true });
  }

  if (profile.isPending || info.isPending) return <LoadingState label="Loading the profile…" />;
  if (profile.isError || info.isError) {
    return (
      <div className="space-y-4">
        <title>Profile | SkillForge</title>
        <ErrorMessage error={profile.error ?? info.error} onRetry={() => (profile.isError ? profile.refetch() : info.refetch())} title="This profile could not be loaded." />
        <Link to={wsPath.trainees} className="text-sm font-medium text-emerald-800 hover:underline">Back to the trainees</Link>
      </div>
    );
  }

  const { user, summary } = profile.data;
  const { person, permissions } = info.data;
  const isTraineeProfile = person.role === ROLES.EMPLOYEE;
  const trainee = { id: user.id, name: user.name, trainer: user.trainer };
  // The waiting work this viewer may review (empty while it loads, or for a staff profile).
  const toReview = isTraineeProfile ? (pending.data?.items ?? []).filter((row) => row.canReview) : [];
  // The review page links back to this profile (the open tab included).
  const backTo = { backTo: wsPath.trainee(user.id, tab === 'overview' ? undefined : tab), backLabel: `Back to ${user.name}` };

  return (
    <div className="space-y-6">
      <title>{`${user.name} | SkillForge`}</title>
      <PageHeader
        title={user.name}
        description={[user.jobTitle, user.department?.name, ROLE_LABELS[user.role]].filter(Boolean).join(' · ')}
        meta={person.status !== 'active' && <Tag tone="red">Account deactivated</Tag>}
        actions={
          <>
            {permissions.canAssignTrainer && (
              <StaffButton variant="secondary" leftIcon={UserCog} onClick={() => setDialog('trainer')}>
                {user.trainer ? 'Change trainer' : 'Assign trainer'}
              </StaffButton>
            )}
            {toReview.length > 0 && (
              <Link to={wsPath.review(toReview[0].id)} state={backTo} className={staffButtonClasses()}>
                <ClipboardCheck className="size-4" aria-hidden="true" />
                {toReview.length === 1 ? 'Review work' : `Review work (${toReview.length})`}
              </Link>
            )}
            {permissions.canAssignCourse && <StaffButton variant="secondary" leftIcon={BookPlus} onClick={() => setDialog('course')}>Add course</StaffButton>}
            {permissions.canChangeResources && <StaffButton variant="secondary" leftIcon={FilePlus} onClick={() => setDialog('resource')}>Add resource</StaffButton>}
            {permissions.canEditPath && (
              <Link to={wsPath.traineePath(user.id)} className={staffButtonClasses()}>
                <Route className="size-4" aria-hidden="true" />
                Edit learning path
              </Link>
            )}
          </>
        }
      />
      {/* The work that waits for this viewer's review, on every tab. */}
      {toReview.length > 0 && <WorkToReview rows={toReview} backTo={backTo} />}
      {isTraineeProfile ? (
        <StaffTabs label="Trainee profile" tabs={TABS.map((item) => (item.id === 'courses' ? { ...item, count: info.data.courses.length } : item))} value={tab} onChange={openTab}>
          {tab === 'overview' && <OverviewTab user={user} summary={summary} info={info.data} />}
          {tab === 'courses' && <CoursesTab courses={info.data.courses} toReview={toReview} backTo={backTo} />}
          {tab === 'path' && <PathTab path={info.data.path} userId={user.id} canEdit={permissions.canEditPath} />}
          {tab === 'resources' && <ResourcesTab userId={user.id} canAdd={permissions.canChangeResources} onAdd={() => setDialog('resource')} />}
          {tab === 'assessments' && <AssessmentsTab userId={user.id} courses={info.data.courses} backTo={backTo} />}
          {tab === 'activity' && <ActivityTab userId={user.id} />}
        </StaffTabs>
      ) : (
        <OverviewTab user={user} summary={summary} info={info.data} />
      )}
      {/* key: a fresh form each time a dialog opens. */}
      {dialog === 'trainer' && <AssignTrainerDialog key="trainer" open trainee={trainee} currentInstruction={person.trainerInstruction} onClose={() => setDialog(null)} />}
      {dialog === 'course' && <AddCourseDialog key="course" open trainee={trainee} onClose={() => setDialog(null)} />}
      {dialog === 'resource' && <TraineeResourceDialog key="resource" open traineeId={user.id} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** One "label: value" line of the details list. */
function Detail({ label, children }) {
  return (
    <div className="grid grid-cols-1 gap-0.5 py-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-sm text-zinc-500">{label}</dt>
      <dd className="text-sm text-zinc-900">{children}</dd>
    </div>
  );
}

/** Overview: the numbers, the details, the trainer's instruction and the current course. */
function OverviewTab({ user, summary, info }) {
  const current = info.path?.current;
  return (
    <div className="space-y-6">
      {info.path && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Courses" value={summary.total} />
          <StatCard label="Completed" value={summary.completed} />
          <StatCard label="In progress" value={summary.inProgress} />
          <StatCard label="Overdue" value={summary.overdue} />
          <StatCard label="Path done" value={`${info.path.completedCount}/${info.path.total}`} />
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel title="Details">
          <dl className="divide-y divide-zinc-100">
            <Detail label="Email">{user.email}</Detail>
            <Detail label="Employee ID">{user.employeeId ?? '—'}</Detail>
            <Detail label="Department">{user.department?.name ?? '—'}</Detail>
            <Detail label="Manager">{user.manager?.name ?? '—'}</Detail>
            {info.path && <Detail label="Trainer">{user.trainer?.name ?? 'No trainer yet'}</Detail>}
            <Detail label="Joined">{user.createdAt ? formatDate(user.createdAt) : '—'}</Detail>
            {info.path && <Detail label="Groups">{info.groups.length === 0 ? 'None' : info.groups.map((group) => group.name).join(', ')}</Detail>}
          </dl>
        </Panel>
        {info.path && (
          <Panel title="Now">
            {current ? (
              <div className="space-y-2">
                <p className="text-sm text-zinc-600">Current course of the learning path</p>
                <p className="font-medium text-zinc-900">{current.course.title}</p>
                <ProgressMeter percent={current.enrollment.progressPercent} label={`${current.course.title} progress`} />
                {current.enrollment.dueDate && (
                  <p className={cn('text-sm', current.enrollment.isOverdue ? 'font-medium text-red-700' : 'text-zinc-600')}>
                    {current.enrollment.isOverdue ? 'Overdue since ' : 'Due '}
                    {formatDate(current.enrollment.dueDate)}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-zinc-600">{info.path.total === 0 ? 'No courses yet. Use “Add course” or edit the learning path.' : 'Every course of the path is completed.'}</p>
            )}
            {info.person.trainerInstruction && (
              <div className="mt-4 rounded-md border border-zinc-200 bg-zinc-50 p-3">
                <p className="text-xs font-medium tracking-wide text-zinc-600 uppercase">Instruction for the trainer</p>
                <p className="mt-1 text-sm whitespace-pre-line text-zinc-800">{info.person.trainerInstruction}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {info.person.trainerAssignedBy ? `By ${info.person.trainerAssignedBy.name}` : ''}
                  {info.person.trainerAssignedAt ? ` · ${formatDate(info.person.trainerAssignedAt)}` : ''}
                </p>
              </div>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}

/**
 * The handed-in work of this trainee that waits for the viewer's review (the course trainer, the
 * trainee's trainer or manager, or an admin). Each row opens the review page: Pass or Return for changes.
 */
function WorkToReview({ rows, backTo }) {
  return (
    <Panel title="Work to review" description="Handed-in work of this trainee that waits for your review. A course completes only after its work is passed." padded={false}>
      <ul className="divide-y divide-zinc-100">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium text-zinc-900">{row.activity.title}</p>
              <p className="text-xs text-zinc-500">
                {[row.course?.title ?? 'Deleted course', `Attempt ${row.attempt}`, `handed in ${formatRelative(row.submittedAt)}`].join(' · ')}
                {row.isLate && <span className="text-red-700"> · Late</span>}
              </p>
            </div>
            <Link to={wsPath.review(row.id)} state={backTo} className={staffButtonClasses({ size: 'sm' })}>Review work</Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** Courses: every assigned course, with where it came from (individual or group). */
function CoursesTab({ courses, toReview, backTo }) {
  // The first waiting piece of work of each course that this viewer may review, by course id.
  const reviewOf = new Map();
  for (const row of toReview) if (row.course && !reviewOf.has(row.course.id)) reviewOf.set(row.course.id, row);
  if (courses.length === 0) return <EmptyMessage title="No courses yet.">Use “Add course” to assign the first one.</EmptyMessage>;
  return (
    <Panel padded={false}>
      <div className={table.wrap}>
        <table className={cn(table.table, 'min-w-[64rem]')}>
          <caption className="sr-only">Assigned courses</caption>
          <thead>
            <tr>
              <th scope="col" className={table.th}>Course</th>
              <th scope="col" className={table.th}>Source</th>
              <th scope="col" className={table.th}>Assigned</th>
              <th scope="col" className={table.th}>Start</th>
              <th scope="col" className={table.th}>Due</th>
              <th scope="col" className={table.th}>Priority</th>
              <th scope="col" className={table.th}>Progress</th>
              <th scope="col" className={table.th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {courses.map((item) => (
              <tr key={item.id} className={table.row}>
                <td className={table.td}>
                  <p className="font-medium text-zinc-900">{item.course.title}</p>
                  {item.instructions && <p className="line-clamp-1 text-xs text-zinc-500">{item.instructions}</p>}
                </td>
                <td className={table.td}><Tag tone={item.groupName ? 'blue' : 'neutral'}>{item.sourceLabel}</Tag></td>
                <td className={table.td}>
                  {item.assignedAt ? formatDate(item.assignedAt) : '—'}
                  <p className="text-xs text-zinc-500">{item.assignedBy ? `By ${item.assignedBy.name}` : ''}</p>
                </td>
                <td className={table.td}>{item.startDate ? formatDate(item.startDate) : '—'}</td>
                <td className={cn(table.td, item.isOverdue && 'font-medium text-red-700')}>{item.dueDate ? formatDate(item.dueDate) : '—'}{item.isOverdue && <span className="block text-xs">Overdue</span>}</td>
                <td className={table.td}>{ASSIGNMENT_PRIORITY_LABELS[item.priority] ?? 'Normal'}</td>
                <td className={table.td}><ProgressMeter percent={item.progressPercent} label={`${item.course.title} progress`} /></td>
                <td className={table.td}>
                  <Tag tone={item.status === ENROLLMENT_STATUS.COMPLETED ? 'blue' : item.status === ENROLLMENT_STATUS.IN_PROGRESS ? 'green' : 'neutral'}>{ENROLLMENT_STATUS_LABELS[item.status]}</Tag>
                  {item.awaitingReview && <p className="mt-1 text-xs text-amber-800">Waiting for review</p>}
                  {/* The viewer may review it: open the review page from here. */}
                  {reviewOf.has(item.course.id) && (
                    <Link to={wsPath.review(reviewOf.get(item.course.id).id)} state={backTo} className={staffButtonClasses({ size: 'sm', className: 'mt-2' })}>Review work</Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Learning path: the order the trainee follows, top to bottom, with each course's state. */
function PathTab({ path, userId, canEdit }) {
  return (
    <Panel
      title={path.name}
      description={path.description || 'The trainee follows the courses top to bottom. A locked course opens when the courses before it are done.'}
      actions={canEdit && <Link to={wsPath.traineePath(userId)} className={staffButtonClasses({ variant: 'secondary', size: 'sm' })}>Edit path</Link>}
    >
      {path.goals.length > 0 && (
        <div className="mb-4">
          <p className="text-sm font-medium text-zinc-800">Goals</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-zinc-700">
            {path.goals.map((goal) => <li key={goal}>{goal}</li>)}
          </ul>
        </div>
      )}
      {path.items.length === 0 ? (
        <EmptyMessage title="The path is empty." />
      ) : (
        <ol className="space-y-2">
          {path.items.map((item) => (
            <li key={item.entryId} className="flex flex-wrap items-center gap-3 rounded-md border border-zinc-200 px-3 py-2.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700 tabular-nums">{item.position}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-zinc-900">{item.course.title}</p>
                <p className="text-xs text-zinc-500">
                  {item.groupName ? `Group: ${item.groupName}` : 'Individual'}
                  {item.state === 'locked' && item.lockedBy.length > 0 && ` · after ${item.lockedBy.map((course) => course.title).join(', ')}`}
                </p>
              </div>
              <span className="w-28"><ProgressMeter percent={item.enrollment.progressPercent} label={`${item.course.title} progress`} /></span>
              <Tag tone={PATH_STATES[item.state].tone}>
                {item.state === 'locked' && <Lock className="mr-1 inline size-3" aria-hidden="true" />}
                {PATH_STATES[item.state].label}
              </Tag>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/** Resources: the PDFs and links added for this trainee. */
function ResourcesTab({ userId, canAdd, onAdd }) {
  const query = useQuery({ queryKey: wsKeys.traineeResources(userId), queryFn: () => listTraineeResources(userId) });
  return (
    <Panel title="Resources" description="Extra material for this trainee. Course lessons are not listed here." actions={canAdd && <StaffButton variant="secondary" size="sm" leftIcon={FilePlus} onClick={onAdd}>Add resource</StaffButton>} padded={false}>
      {query.isPending && <LoadingState label="Loading the resources…" />}
      {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
      {query.data && query.data.items.length === 0 && <EmptyMessage title="No resources yet." />}
      {query.data && query.data.items.length > 0 && <TraineeResourceTable items={query.data.items} />}
    </Panel>
  );
}

/** Assessments: quiz scores of each course, and every piece of handed-in work with its review. */
function AssessmentsTab({ userId, courses, backTo }) {
  const query = useQuery({ queryKey: wsKeys.submissions({ traineeId: userId, status: 'all' }), queryFn: () => listSubmissions({ traineeId: userId, status: 'all' }) });
  const scored = courses.filter((item) => typeof item.quizScore === 'number');
  return (
    <div className="space-y-6">
      <LockedAssessments userId={userId} />
      <Panel title="Course scores" description="The average quiz score of each course with a score." padded={false}>
        {scored.length === 0 ? (
          <EmptyMessage title="No scores yet." />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {scored.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 truncate">{item.course.title}</span>
                <span className="font-medium tabular-nums">{item.quizScore}%</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Handed-in work" padded={false}>
        {query.isPending && <LoadingState label="Loading the work…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="Nothing handed in yet." />}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[48rem]')}>
              <caption className="sr-only">Handed-in work</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Task</th>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={`${table.th} text-right`}>Attempt</th>
                  <th scope="col" className={table.th}>Handed in</th>
                  <th scope="col" className={`${table.th} text-right`}>Marks</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((row) => (
                  <tr key={row.id} className={table.row}>
                    <td className={table.td}><Link to={wsPath.review(row.id)} state={backTo} className="font-medium hover:underline">{row.activity.title}</Link></td>
                    <td className={table.td}>{row.course?.title ?? 'Deleted course'}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{row.attempt}</td>
                    <td className={table.td}>{formatDate(row.submittedAt)}{row.isLate && <span className="block text-xs text-red-700">Late</span>}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{row.marks === null || row.marks === undefined ? '—' : `${row.marks}/${row.maxMarks}`}</td>
                    <td className={table.td}><Tag tone={REVIEW_TONES[row.status] ?? 'neutral'}>{REVIEW_STATUS_LABELS[row.status] ?? row.status}</Tag></td>
                    {/* Review: work that waits and that this viewer may review. View: everything else. */}
                    <td className={`${table.td} text-right`}>
                      {row.canReview ? (
                        <Link to={wsPath.review(row.id)} state={backTo} className={staffButtonClasses({ size: 'sm' })}>Review</Link>
                      ) : (
                        <Link to={wsPath.review(row.id)} state={backTo} className="text-sm font-medium text-emerald-800 hover:underline">View</Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

/** Activity: the trainee's history, newest first. */
function ActivityTab({ userId }) {
  const query = useQuery({ queryKey: wsKeys.traineeActivity(userId), queryFn: () => getTraineeActivity(userId) });
  return (
    <Panel title="Activity" padded={false}>
      {query.isPending && <LoadingState label="Loading the activity…" />}
      {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
      {query.data && query.data.items.length === 0 && <EmptyMessage title="No activity yet." />}
      {query.data && query.data.items.length > 0 && (
        <ol className="divide-y divide-zinc-100">
          {query.data.items.slice(0, 100).map((item) => (
            <li key={item.id} className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-[minmax(0,1fr)_10rem] sm:gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-900">{item.title}</p>
                {item.detail && <p className="text-xs text-zinc-500">{item.detail}</p>}
              </div>
              <p className="text-sm text-zinc-600 sm:text-right" title={formatDate(item.at)}>{formatRelative(item.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/**
 * Assessments with no tries left that the trainee did not pass: the trainee cannot go on until
 * staff give one more attempt. Shows nothing when no assessment is locked.
 */
function LockedAssessments({ userId }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: [...wsKeys.profile(userId), 'locked-assessments'], queryFn: () => listLockedAssessments(userId) });
  const grant = useMutation({
    mutationFn: (activityId) => grantExtraAttempt(userId, activityId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success('One more attempt is given. The trainee can try again now.');
    },
    onError: (error) => staffToast.error(error.message),
  });
  if (!query.data || query.data.items.length === 0) return null;
  return (
    <Panel title="Out of attempts" description="The trainee used every try and did not pass. Give one more attempt so they can go on." padded={false}>
      <ul className="divide-y divide-zinc-100">
        {query.data.items.map((item) => (
          <li key={item.activity.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium text-zinc-900">{item.activity.title}</p>
              <p className="text-xs text-zinc-500">
                {[item.activity.typeLabel, item.course?.title, `${item.used} of ${item.max} tries used`, item.extra > 0 ? `${item.extra} extra given before` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            {item.canGrant && (
              <StaffButton variant="secondary" size="sm" loading={grant.isPending && grant.variables === item.activity.id} disabled={grant.isPending} onClick={() => grant.mutate(item.activity.id)}>
                Give one more attempt
              </StaffButton>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
