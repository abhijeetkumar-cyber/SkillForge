// useQuery loads the report; keepPreviousData keeps the old tables while the filters change.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The download icon.
import { Download } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SelectField, StaffButton, StatCard, Tag, table } from '@/components/staff';
// The learner statuses.
import { LEARNER_STATUS } from '@/constants/training';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate } from '@/lib/dates';
// Make a CSV file in the browser.
import { downloadCsv } from '@/lib/downloadCsv';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The reports service.
import { getReports } from '@/services/reportService';

// The tone of each learner status.
const STATUS_TONES = { [LEARNER_STATUS.FALLING_BEHIND]: 'red', [LEARNER_STATUS.LEARNING]: 'green', [LEARNER_STATUS.COMPLETED]: 'blue' };

/**
 * Reports (/workspace/reports): plain tables (no charts) of the trainees in the viewer's scope,
 * by trainee, course, department and trainer, with filters. Each table downloads as a CSV file.
 */
export default function ReportsPage() {
  const [filters, setFilter] = useUrlFilters({ departmentId: '', trainerId: '', courseId: '', status: '' });
  const query = useQuery({ queryKey: wsKeys.reports(filters), queryFn: () => getReports(filters), placeholderData: keepPreviousData });
  const data = query.data;
  const toOptions = (list) => (list ?? []).map((item) => ({ value: item.id, label: item.name }));
  // The date in the file names, like "2026-12-09".
  const stamp = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <title>Reports | SkillForge</title>
      <PageHeader title="Reports" description="Training numbers in tables. Use the filters, then download a table as a CSV file for Excel or Google Sheets." />
      <Panel>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SelectField label="Department" placeholder="All departments" options={toOptions(data?.filters.departments)} value={filters.departmentId} onChange={(event) => setFilter('departmentId', event.target.value)} />
          <SelectField label="Trainer" placeholder="All trainers" options={toOptions(data?.filters.trainers)} value={filters.trainerId} onChange={(event) => setFilter('trainerId', event.target.value)} />
          <SelectField label="Course" placeholder="All courses" options={toOptions(data?.filters.courses)} value={filters.courseId} onChange={(event) => setFilter('courseId', event.target.value)} />
          <SelectField label="Learner status" placeholder="All statuses" options={toOptions(data?.filters.statuses)} value={filters.status} onChange={(event) => setFilter('status', event.target.value)} />
        </div>
      </Panel>
      {query.isPending && <LoadingState label="Loading the reports…" />}
      {query.isError && <ErrorMessage error={query.error} onRetry={() => query.refetch()} />}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            <StatCard label="Trainees" value={data.totals.trainees} />
            <StatCard label="Assigned courses" value={data.totals.assigned} />
            <StatCard label="Completed" value={data.totals.completed} />
            <StatCard label="Completion" value={`${data.totals.completionPercent}%`} />
            <StatCard label="Overdue" value={data.totals.overdue} />
            <StatCard label="Falling behind" value={data.totals.fallingBehind} />
            <StatCard label="Work to review" value={data.totals.pendingReviews} />
          </div>
          <ReportTable
            title="Trainees"
            fileName={`trainees-${stamp}.csv`}
            rows={data.trainees}
            minWidth="min-w-[60rem]"
            columns={[
              { header: 'Trainee', value: (row) => row.name, strong: true },
              { header: 'Department', value: (row) => row.department?.name ?? '' },
              { header: 'Trainer', value: (row) => row.trainer?.name ?? '' },
              { header: 'Courses', value: (row) => row.totalCourses, number: true },
              { header: 'Completed', value: (row) => row.completedCourses, number: true },
              { header: 'Overdue', value: (row) => row.overdueCourses, number: true },
              { header: 'Progress %', value: (row) => row.progressPercent, number: true },
              { header: 'Last active', value: (row) => (row.lastActivityAt ? formatDate(row.lastActivityAt) : 'Never') },
              { header: 'Status', value: (row) => row.statusLabel, render: (row) => <Tag tone={STATUS_TONES[row.status] ?? 'neutral'}>{row.statusLabel}</Tag> },
            ]}
          />
          <ReportTable
            title="Courses"
            fileName={`courses-${stamp}.csv`}
            rows={data.courses}
            minWidth="min-w-[52rem]"
            columns={[
              { header: 'Course', value: (row) => row.title, strong: true },
              { header: 'Assigned', value: (row) => row.assigned, number: true },
              { header: 'Completed', value: (row) => row.completed, number: true },
              { header: 'In progress', value: (row) => row.inProgress, number: true },
              { header: 'Not started', value: (row) => row.notStarted, number: true },
              { header: 'Overdue', value: (row) => row.overdue, number: true },
              { header: 'Completion %', value: (row) => row.completionPercent, number: true },
              { header: 'Average score %', value: (row) => row.averageScore ?? '', number: true },
            ]}
          />
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
            <ReportTable
              title="Departments"
              fileName={`departments-${stamp}.csv`}
              rows={data.departments}
              minWidth="min-w-[40rem]"
              columns={[
                { header: 'Department', value: (row) => row.name, strong: true },
                { header: 'Trainees', value: (row) => row.trainees, number: true },
                { header: 'Assigned', value: (row) => row.assigned, number: true },
                { header: 'Completed', value: (row) => row.completed, number: true },
                { header: 'Overdue', value: (row) => row.overdue, number: true },
                { header: 'Completion %', value: (row) => row.completionPercent, number: true },
              ]}
            />
            <ReportTable
              title="Trainers"
              fileName={`trainers-${stamp}.csv`}
              rows={data.trainers}
              minWidth="min-w-[40rem]"
              columns={[
                { header: 'Trainer', value: (row) => row.name, strong: true },
                { header: 'Trainees', value: (row) => row.trainees, number: true },
                { header: 'Falling behind', value: (row) => row.fallingBehind, number: true },
                { header: 'Work to review', value: (row) => row.pendingReviews, number: true },
                { header: 'Completion %', value: (row) => row.completionPercent, number: true },
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}

/**
 * One report table with a "Download CSV" button. columns: [{ header, value(row), number, strong, render(row) }];
 * value() gives the CSV text, render() (optional) what the page shows.
 */
function ReportTable({ title, fileName, rows, columns, minWidth }) {
  return (
    <Panel
      title={title}
      padded={false}
      actions={
        <StaffButton variant="secondary" size="sm" leftIcon={Download} disabled={rows.length === 0} onClick={() => downloadCsv(fileName, columns, rows)}>
          Download CSV<span className="sr-only"> of {title.toLowerCase()}</span>
        </StaffButton>
      }
    >
      {rows.length === 0 ? (
        <EmptyMessage title="No rows for these filters." />
      ) : (
        <div className={table.wrap}>
          <table className={cn(table.table, minWidth)}>
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.header} scope="col" className={cn(table.th, column.number && 'text-right')}>{column.header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={table.row}>
                  {columns.map((column) => (
                    <td key={column.header} className={cn(table.td, column.number && 'text-right tabular-nums', column.strong && 'font-medium text-zinc-900')}>
                      {column.render ? column.render(row) : column.value(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
