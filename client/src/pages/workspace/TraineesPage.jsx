// Link opens a trainee's profile.
import { Link } from 'react-router';
// useQuery loads the list; keepPreviousData keeps the old rows while new filters load.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, SearchField, SelectField, StatCard, Tag, table } from '@/components/staff';
// The role values.
import { ROLES } from '@/constants/roles';
// The learner statuses and their words.
import { LEARNER_STATUS, LEARNER_STATUS_LABELS } from '@/constants/training';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// The logged-in user.
import { useAuth } from '@/hooks/useAuth';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The supervision service (the trainee rows and the filter options).
import { getSupervision } from '@/services/supervisionService';

// The options of the status filter, and the tone of each status.
const STATUS_OPTIONS = Object.values(LEARNER_STATUS).map((status) => ({ value: status, label: LEARNER_STATUS_LABELS[status] }));
const LEARNER_TONES = { [LEARNER_STATUS.FALLING_BEHIND]: 'red', [LEARNER_STATUS.LEARNING]: 'green', [LEARNER_STATUS.COMPLETED]: 'blue' };

// The sort orders of the table. Each compares two rows.
const SORTS = {
  name: { label: 'Name (A to Z)', compare: (a, b) => a.name.localeCompare(b.name) },
  progress: { label: 'Least progress first', compare: (a, b) => a.progressPercent - b.progressPercent || a.name.localeCompare(b.name) },
  activity: { label: 'Longest inactive first', compare: (a, b) => (a.lastActivityAt ?? '').localeCompare(b.lastActivityAt ?? '') || a.name.localeCompare(b.name) },
  pending: { label: 'Most work to review', compare: (a, b) => b.pendingReviews - a.pendingReviews || a.name.localeCompare(b.name) },
};
const SORT_OPTIONS = Object.entries(SORTS).map(([value, sort]) => ({ value, label: sort.label }));

/**
 * Trainees (/workspace/trainees): the trainees of the viewer (admin: all; manager: their team;
 * trainer: their trainees) with search, filters for department, trainer and status, and a sort.
 * The name opens the trainee's profile.
 */
export default function TraineesPage() {
  const { user } = useAuth();
  const [filters, setFilter] = useUrlFilters({ search: '', departmentId: '', trainerId: '', status: '', sort: 'name' });
  // The service filters; the sort is only the order of the rows on this page.
  const { sort, ...serviceFilters } = filters;
  const query = useQuery({ queryKey: wsKeys.supervision(serviceFilters), queryFn: () => getSupervision(serviceFilters), placeholderData: keepPreviousData });
  const totals = query.data?.totals;
  const rows = [...(query.data?.items ?? [])].sort((SORTS[sort] ?? SORTS.name).compare);
  // The page title of the role.
  const pageTitle = user.role === ROLES.ADMIN ? 'Trainees' : 'My trainees';
  const toOptions = (list) => (list ?? []).map((item) => ({ value: item.id, label: item.name }));

  return (
    <div className="space-y-6">
      <title>{`${pageTitle} | SkillForge`}</title>
      <PageHeader
        title={pageTitle}
        description={
          {
            [ROLES.ADMIN]: 'Every trainee in the company. Open a profile to see courses, the learning path, resources, assessments and activity.',
            [ROLES.MANAGER]: 'The trainees of your team. Open a profile to choose a trainer, add courses or resources.',
            [ROLES.TRAINER]: 'Trainees whose manager chose you as their trainer. Open a profile to edit their learning path.',
          }[user.role]
        }
      />
      {totals && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Trainees" value={totals.trainees} />
          <StatCard label="Actively learning" value={totals.activelyLearning} />
          <StatCard label="Falling behind" value={totals.fallingBehind} />
          <StatCard label="All completed" value={totals.completed} />
          <StatCard label="Work to review" value={totals.pendingAssessments} />
        </div>
      )}
      <Panel padded={false}>
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <SearchField label="Search trainees" placeholder="Search by name, email, ID or job" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Department" placeholder="All departments" options={toOptions(query.data?.filters.departments)} value={filters.departmentId} onChange={(event) => setFilter('departmentId', event.target.value)} />
          <SelectField aria-label="Trainer" placeholder="All trainers" options={toOptions(query.data?.filters.trainers)} value={filters.trainerId} onChange={(event) => setFilter('trainerId', event.target.value)} />
          <SelectField aria-label="Status" placeholder="All statuses" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value)} />
          <SelectField aria-label="Sort" options={SORT_OPTIONS} value={sort} onChange={(event) => setFilter('sort', event.target.value === 'name' ? '' : event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading the trainees…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && rows.length === 0 && <EmptyMessage title="No trainees match.">Change the search or the filters.</EmptyMessage>}
        {rows.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[66rem]')}>
              <caption className="sr-only">{pageTitle}</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainee</th>
                  <th scope="col" className={table.th}>Department</th>
                  <th scope="col" className={table.th}>Learning path</th>
                  <th scope="col" className={`${table.th} text-right`}>Courses</th>
                  <th scope="col" className={table.th}>Progress</th>
                  <th scope="col" className={`${table.th} text-right`}>Work to review</th>
                  <th scope="col" className={table.th}>Last active</th>
                  <th scope="col" className={table.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.trainee(row.id)} className="font-medium text-zinc-900 hover:underline">{row.name}</Link>
                      <p className="text-xs text-zinc-500">{[row.employeeId, row.trainer ? `Trainer: ${row.trainer.name}` : 'No trainer yet'].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className={table.td}>{row.department?.name ?? '—'}</td>
                    <td className={table.td}>
                      {row.pathTotal === 0 ? (
                        <span className="text-zinc-500">No courses yet</span>
                      ) : (
                        <>
                          <p className="max-w-56 truncate">{row.currentCourse ? `Now: ${row.currentCourse.title}` : 'Path completed'}</p>
                          <p className="text-xs text-zinc-500 tabular-nums">{row.pathCompleted} of {row.pathTotal} done</p>
                        </>
                      )}
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{row.completedCourses}/{row.totalCourses}</td>
                    <td className={table.td}><ProgressMeter percent={row.progressPercent} label={`${row.name} progress`} /></td>
                    <td className={`${table.td} text-right tabular-nums`}>{row.pendingReviews}</td>
                    <td className={table.td}>{row.lastActivityAt ? formatRelative(row.lastActivityAt) : 'Never'}</td>
                    <td className={table.td}>
                      <Tag tone={LEARNER_TONES[row.status] ?? 'neutral'}>{row.statusLabel}</Tag>
                      {row.accountStatus !== 'active' && <p className="mt-1 text-xs text-zinc-500">Account deactivated</p>}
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
