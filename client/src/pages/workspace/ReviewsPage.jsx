// Link opens one review.
import { Link } from 'react-router';
// useQuery loads the list; keepPreviousData keeps the old rows while the filters change.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SelectField, StatCard, Tag, table } from '@/components/staff';
// The review statuses and their words; the activity types.
import { REVIEW_STATUS, REVIEW_STATUS_LABELS } from '@/constants/courses';
import { ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The submissions service.
import { listSubmissions } from '@/services/submissionService';

// The options of the status filter ("all" shows every status).
const STATUS_OPTIONS = [
  ...Object.values(REVIEW_STATUS).map((status) => ({ value: status, label: REVIEW_STATUS_LABELS[status] })),
  { value: 'all', label: 'All statuses' },
];
const REVIEW_TONES = { [REVIEW_STATUS.PENDING]: 'amber', [REVIEW_STATUS.PASSED]: 'green', [REVIEW_STATUS.RETURNED]: 'red' };

/**
 * Reviews (/workspace/reviews): handed-in assignments, practical tasks and short-answer quizzes.
 * Waiting work comes first, oldest first. A trainer reviews the work of their courses and trainees,
 * a manager the work of their team, an admin all work. The row opens the review page.
 */
export default function ReviewsPage() {
  const [filters, setFilter] = useUrlFilters({ status: REVIEW_STATUS.PENDING });
  const query = useQuery({ queryKey: wsKeys.submissions(filters), queryFn: () => listSubmissions(filters), placeholderData: keepPreviousData });
  const summary = query.data?.summary;

  return (
    <div className="space-y-6">
      <title>Reviews | SkillForge</title>
      <PageHeader title="Reviews" description="Work handed in by trainees. Pass it, or return it with feedback. A course completes only after its work is passed." />
      {summary && (
        <div className="grid grid-cols-3 gap-3">
          <StatCard label="Waiting for review" value={summary.pending} />
          <StatCard label="Passed" value={summary.passed} />
          <StatCard label="Returned" value={summary.returned} />
        </div>
      )}
      <Panel padded={false}>
        {/* The filter row: the line under it runs the full width; the field itself stays narrow. */}
        <div className="border-b border-zinc-200 p-4">
          <SelectField aria-label="Status" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value === REVIEW_STATUS.PENDING ? '' : event.target.value)} className="sm:max-w-xs" />
        </div>
        {query.isPending && <LoadingState label="Loading the work…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && <EmptyMessage title={filters.status === REVIEW_STATUS.PENDING ? 'Nothing is waiting for review.' : 'No work matches.'} />}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[56rem]')}>
              <caption className="sr-only">Handed-in work</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainee</th>
                  <th scope="col" className={table.th}>Task</th>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={`${table.th} text-right`}>Attempt</th>
                  <th scope="col" className={table.th}>Handed in</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((row) => (
                  <tr key={row.id} className={table.row}>
                    <td className={table.td}>{row.trainee ? <Link to={wsPath.trainee(row.trainee.id)} className="font-medium hover:underline">{row.trainee.name}</Link> : '—'}</td>
                    <td className={table.td}>
                      {row.activity.title}
                      <p className="text-xs text-zinc-500">{ACTIVITY_TYPE_LABELS[row.activity.type] ?? row.activity.type}</p>
                    </td>
                    <td className={table.td}>{row.course?.title ?? 'Deleted course'}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{row.attempt}</td>
                    <td className={table.td}>
                      <span title={formatDate(row.submittedAt)}>{formatRelative(row.submittedAt)}</span>
                      {row.isLate && <span className="block text-xs text-red-700">After the deadline</span>}
                    </td>
                    <td className={table.td}><Tag tone={REVIEW_TONES[row.status] ?? 'neutral'}>{REVIEW_STATUS_LABELS[row.status] ?? row.status}</Tag></td>
                    <td className={`${table.td} text-right`}>
                      <Link to={wsPath.review(row.id)} className="text-sm font-medium text-emerald-800 hover:underline">
                        {row.canReview ? 'Review' : 'Open'}<span className="sr-only"> {row.activity.title} by {row.trainee?.name}</span>
                      </Link>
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
