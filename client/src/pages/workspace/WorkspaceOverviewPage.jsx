// Link opens the lists behind the numbers.
import { Link } from 'react-router';
// useQuery loads the overview.
import { useQuery } from '@tanstack/react-query';
// The icons of the quick actions.
import { BarChart3, BookOpen, ClipboardCheck, Hammer, Mail, Route, UserCog, Users, UsersRound } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, StatCard, Tag, staffButtonClasses, table } from '@/components/staff';
// The review statuses and their words.
import { REVIEW_STATUS, REVIEW_STATUS_LABELS } from '@/constants/courses';
// The role values and names.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The learner statuses.
import { LEARNER_STATUS } from '@/constants/training';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// The logged-in user.
import { useAuth } from '@/hooks/useAuth';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The overview numbers (made in the service, never here).
import { getWorkspaceOverview } from '@/services/workspaceService';

// The quick actions of each role: the most common jobs, one click away.
const QUICK_ACTIONS = {
  [ROLES.ADMIN]: [
    { to: wsPath.invitations, label: 'Invite people', icon: Mail },
    { to: wsPath.users, label: 'Manage users', icon: UserCog },
    { to: wsPath.courses, label: 'Courses', icon: BookOpen },
    { to: wsPath.reports, label: 'Reports', icon: BarChart3 },
  ],
  [ROLES.MANAGER]: [
    { to: wsPath.trainees, label: 'My trainees', icon: Users },
    { to: wsPath.courses, label: 'Assign a course', icon: BookOpen },
    { to: wsPath.groups, label: 'Groups', icon: UsersRound },
    { to: wsPath.reports, label: 'Reports', icon: BarChart3 },
  ],
  [ROLES.TRAINER]: [
    { to: wsPath.courseNew, label: 'Create course', icon: Hammer },
    { to: wsPath.reviews, label: 'Review work', icon: ClipboardCheck },
    { to: wsPath.paths, label: 'Learning paths', icon: Route },
    { to: wsPath.groups, label: 'My groups', icon: UsersRound },
  ],
};

// The tone of each review status.
const REVIEW_TONES = { [REVIEW_STATUS.PENDING]: 'amber', [REVIEW_STATUS.PASSED]: 'green', [REVIEW_STATUS.RETURNED]: 'red' };

/**
 * The workspace home (/workspace): the numbers of the role, quick actions, the trainees who need
 * attention, the newest handed-in work and the next deadlines. Every number links to its list.
 */
export default function WorkspaceOverviewPage() {
  const { user } = useAuth();
  const query = useQuery({ queryKey: wsKeys.overview, queryFn: getWorkspaceOverview });

  return (
    <div className="space-y-6">
      <title>Overview | SkillForge</title>
      <PageHeader
        title={`Welcome, ${user.name.split(' ')[0]}`}
        description={`${ROLE_LABELS[user.role]} overview: what needs your attention today.`}
      />
      {/* Quick actions. */}
      <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
        {(QUICK_ACTIONS[user.role] ?? []).map((action) => {
          const Icon = action.icon;
          return (
            <Link key={action.to} to={action.to} className={staffButtonClasses({ variant: 'secondary' })}>
              <Icon className="size-4" aria-hidden="true" />
              {action.label}
            </Link>
          );
        })}
      </nav>
      {query.isPending && <LoadingState label="Loading the overview…" />}
      {query.isError && <ErrorMessage error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (
        <>
          <Counts role={user.role} counts={query.data.counts} />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <NeedsAttention rows={query.data.needsAttention} />
            <Deadlines rows={query.data.deadlines} />
          </div>
          <RecentSubmissions rows={query.data.recentSubmissions} canReview={user.role === ROLES.TRAINER || user.role === ROLES.ADMIN} />
        </>
      )}
    </div>
  );
}

/** The stat cards of the role. */
function Counts({ role, counts }) {
  if (role === ROLES.ADMIN) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Active users" value={counts.users} hint={`${counts.deactivated} deactivated`} to={wsPath.users} />
        <StatCard label="Trainees" value={counts.trainees} to={wsPath.trainees} />
        <StatCard label="Trainers" value={counts.trainers} to={wsPath.trainers} />
        <StatCard label="Managers" value={counts.managers} to={wsPath.managers} />
        <StatCard label="Courses" value={counts.courses} hint={`${counts.publishedCourses} published`} to={wsPath.courses} />
        <StatCard label="Active learning paths" value={counts.activePaths} to={wsPath.paths} />
        <StatCard label="Pending invites" value={counts.pendingInvites} to={wsPath.invitations} />
        <StatCard label="Course completion" value={`${counts.completionPercent}%`} hint={`${counts.overdue} overdue`} to={wsPath.reports} />
      </div>
    );
  }
  if (role === ROLES.MANAGER) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="My trainees" value={counts.trainees} to={wsPath.trainees} />
        <StatCard label="Their trainers" value={counts.trainers} to={wsPath.trainers} />
        <StatCard label="Active courses" value={counts.activeCourses} to={wsPath.assignments} />
        <StatCard label="Behind schedule" value={counts.behindSchedule} to={`${wsPath.trainees}?status=${LEARNER_STATUS.FALLING_BEHIND}`} />
        <StatCard label="Deadlines in 14 days" value={counts.upcomingDeadlines} to={wsPath.assignments} />
        <StatCard label="Completed courses" value={counts.completedCourses} to={wsPath.reports} />
        <StatCard label="Pending assessments" value={counts.pendingAssessments} hint="Work the trainers still review" />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <StatCard label="My trainees" value={counts.trainees} to={wsPath.trainees} />
      <StatCard label="My groups" value={counts.groups} to={wsPath.groups} />
      <StatCard label="My courses" value={counts.courses} hint={`${counts.publishedCourses} published`} to={wsPath.courses} />
      <StatCard label="Active paths" value={counts.activePaths} to={wsPath.paths} />
      <StatCard label="Work to review" value={counts.pendingReviews} to={wsPath.reviews} />
    </div>
  );
}

/** Trainees falling behind or with work waiting for review. */
function NeedsAttention({ rows }) {
  return (
    <Panel title="Trainees who need attention" padded={false}>
      {rows.length === 0 ? (
        <EmptyMessage title="Nobody needs attention.">No trainee is falling behind, and no work is waiting.</EmptyMessage>
      ) : (
        <ul className="divide-y divide-zinc-100">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <Link to={wsPath.trainee(row.id)} className="font-medium text-zinc-900 hover:underline">{row.name}</Link>
                <p className="text-xs text-zinc-500">{row.statusReason ?? (row.pendingReviews > 0 ? `${row.pendingReviews} piece(s) of work to review` : row.statusLabel)}</p>
              </div>
              <Tag tone={row.status === LEARNER_STATUS.FALLING_BEHIND ? 'red' : 'amber'}>{row.status === LEARNER_STATUS.FALLING_BEHIND ? 'Falling behind' : 'Work to review'}</Tag>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The next deadlines of open courses (overdue first). */
function Deadlines({ rows }) {
  return (
    <Panel title="Next deadlines" padded={false}>
      {rows.length === 0 ? (
        <EmptyMessage title="No deadlines in the next 14 days." />
      ) : (
        <ul className="divide-y divide-zinc-100">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-zinc-900">{row.course.title}</p>
                <p className="text-xs text-zinc-500">
                  {row.trainee ? <Link to={wsPath.trainee(row.trainee.id)} className="hover:underline">{row.trainee.name}</Link> : 'Unknown trainee'}
                </p>
              </div>
              <span className={cn('text-sm tabular-nums', row.isOverdue ? 'font-medium text-red-700' : 'text-zinc-700')}>
                {row.isOverdue ? 'Overdue · ' : 'Due '}
                {formatDate(row.dueDate)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The newest handed-in work. canReview: the trainee and course link to the review page. */
function RecentSubmissions({ rows, canReview }) {
  return (
    <Panel title="Recent submissions" actions={canReview && <Link to={wsPath.reviews} className="text-sm font-medium text-emerald-800 hover:underline">All reviews</Link>} padded={false}>
      {rows.length === 0 ? (
        <EmptyMessage title="No work handed in yet." />
      ) : (
        <div className={table.wrap}>
          <table className={cn(table.table, 'min-w-[36rem]')}>
            <caption className="sr-only">Recent submissions</caption>
            <thead>
              <tr>
                <th scope="col" className={table.th}>Trainee</th>
                <th scope="col" className={table.th}>Course</th>
                <th scope="col" className={table.th}>Status</th>
                <th scope="col" className={table.th}>Handed in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={table.row}>
                  <td className={table.td}>{row.trainee ? <Link to={wsPath.trainee(row.trainee.id)} className="font-medium hover:underline">{row.trainee.name}</Link> : '—'}</td>
                  <td className={table.td}>{canReview ? <Link to={wsPath.review(row.id)} className="hover:underline">{row.course?.title ?? 'Deleted course'}</Link> : (row.course?.title ?? 'Deleted course')}</td>
                  <td className={table.td}><Tag tone={REVIEW_TONES[row.status] ?? 'neutral'}>{REVIEW_STATUS_LABELS[row.status] ?? row.status}</Tag></td>
                  <td className={table.td}>{formatRelative(row.submittedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
