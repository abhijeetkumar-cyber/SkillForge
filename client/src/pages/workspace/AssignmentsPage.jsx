// Link opens a trainee or a group.
import { Link } from 'react-router';
// useState keeps the course picker and the chosen course.
import { useState } from 'react';
// useQuery loads the list and the courses; keepPreviousData keeps the old rows while filters load; useQueryClient refreshes after assigning.
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
// The icon of the assign button.
import { BookPlus } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, SearchField, SelectField, StaffButton, StaffDialog, StatCard, Tag, table } from '@/components/staff';
// The dialog that assigns one course to one or many trainees.
import AssignCourseDialog from '@/components/trainer/AssignCourseDialog';
// The priority words.
import { ASSIGNMENT_PRIORITY_LABELS } from '@/constants/courses';
// The enrollment statuses and their words.
import { ENROLLMENT_STATUS, ENROLLMENT_STATUS_LABELS } from '@/constants/training';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// Filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names; dates in words.
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The assignment list and the published courses.
import { listAssignments } from '@/services/enrollmentService';
import { listCatalogue } from '@/services/workspaceService';

// The options of the status filter ("overdue" is a filter of its own in the service).
const STATUS_OPTIONS = [...Object.values(ENROLLMENT_STATUS).map((status) => ({ value: status, label: ENROLLMENT_STATUS_LABELS[status] })), { value: 'overdue', label: 'Overdue' }];
// The tone of each status.
const STATUS_TONES = { [ENROLLMENT_STATUS.COMPLETED]: 'blue', [ENROLLMENT_STATUS.IN_PROGRESS]: 'green' };

/**
 * Assignments (/workspace/assignments): every course assignment the viewer can see, with who got it,
 * from where (an individual assignment, a group or a company rule), the dates, the priority and
 * the progress. "Assign a course" picks a published course, then the trainees.
 */
export default function AssignmentsPage() {
  const queryClient = useQueryClient();
  const [filters, setFilter] = useUrlFilters({ search: '', courseId: '', groupId: '', status: '' });
  // The course picker dialog, its chosen value, and the course the assign dialog is open for.
  const [picking, setPicking] = useState(false);
  const [pickedId, setPickedId] = useState('');
  const [course, setCourse] = useState(null);
  const query = useQuery({ queryKey: wsKeys.assignments(filters), queryFn: () => listAssignments(filters), placeholderData: keepPreviousData });
  const catalogue = useQuery({ queryKey: wsKeys.catalogue({}), queryFn: () => listCatalogue({}), enabled: picking });

  /** Open the assign dialog for the picked course. */
  function continueWithCourse() {
    const found = catalogue.data?.items.find((item) => item.id === pickedId);
    if (!found) return;
    setPicking(false);
    setPickedId('');
    setCourse({ id: found.id, title: found.title });
  }

  /** The assign dialog closed: refresh every workspace list (the new rows show here). */
  function closeAssign() {
    setCourse(null);
    queryClient.invalidateQueries({ queryKey: wsKeys.all });
  }

  const summary = query.data?.summary;
  return (
    <div className="space-y-6">
      <title>Assignments | SkillForge</title>
      <PageHeader
        title="Assignments"
        description="Who got which course, and from where: an individual assignment, a group, or a company rule. Group assignments never replace a trainee’s own entry."
        actions={<StaffButton leftIcon={BookPlus} onClick={() => setPicking(true)}>Assign a course</StaffButton>}
      />
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Assignments" value={summary.total} />
          <StatCard label="Not started" value={summary.notStarted} />
          <StatCard label="In progress" value={summary.inProgress} />
          <StatCard label="Completed" value={summary.completed} />
          <StatCard label="Overdue" value={summary.overdue} />
        </div>
      )}
      <Panel padded={false}>
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <SearchField label="Search assignments" placeholder="Search by trainee, course or ID" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Course" placeholder="All courses" options={(query.data?.filters.courses ?? []).map((item) => ({ value: item.id, label: item.name }))} value={filters.courseId} onChange={(event) => setFilter('courseId', event.target.value)} />
          <SelectField aria-label="Group" placeholder="All sources" options={(query.data?.filters.groups ?? []).map((item) => ({ value: item.id, label: `Group: ${item.name}` }))} value={filters.groupId} onChange={(event) => setFilter('groupId', event.target.value)} />
          <SelectField aria-label="Status" placeholder="All statuses" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading assignments…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && (
          <EmptyMessage title="No assignments match." action={<StaffButton variant="secondary" onClick={() => setPicking(true)}>Assign a course</StaffButton>}>
            Change the filters, or assign a course to your trainees.
          </EmptyMessage>
        )}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[72rem]')}>
              <caption className="sr-only">Course assignments</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainee</th>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={table.th}>Source</th>
                  <th scope="col" className={table.th}>Assigned by</th>
                  <th scope="col" className={table.th}>Assigned</th>
                  <th scope="col" className={table.th}>Start</th>
                  <th scope="col" className={table.th}>Deadline</th>
                  <th scope="col" className={table.th}>Priority</th>
                  <th scope="col" className={table.th}>Progress</th>
                  <th scope="col" className={table.th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((item) => (
                  <tr key={item.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.trainee(item.trainee.id)} className="font-medium text-zinc-900 hover:underline">{item.trainee.name}</Link>
                      <p className="text-xs text-zinc-500">{[item.trainee.employeeId, item.trainee.department?.name].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className={table.td}>{item.course.title}</td>
                    <td className={table.td}>
                      {item.group ? (
                        <Link to={wsPath.group(item.group.id)} className="hover:underline"><Tag tone="blue">{item.sourceLabel}</Tag></Link>
                      ) : (
                        <Tag>{item.sourceLabel}</Tag>
                      )}
                    </td>
                    <td className={table.td}>{item.assignedBy?.name ?? 'Company rule'}</td>
                    <td className={table.td}>{item.assignedAt ? formatDate(item.assignedAt) : '—'}</td>
                    <td className={table.td}>{item.startDate ? formatDate(item.startDate) : '—'}</td>
                    <td className={cn(table.td, item.isOverdue && 'font-medium text-red-700')}>
                      {item.dueDate ? formatDate(item.dueDate) : '—'}
                      {item.isOverdue && <span className="block text-xs">Overdue</span>}
                    </td>
                    <td className={table.td}>{ASSIGNMENT_PRIORITY_LABELS[item.priority] ?? item.priority}</td>
                    <td className={table.td}><ProgressMeter percent={item.progressPercent} label={`${item.trainee.name}, ${item.course.title} progress`} /></td>
                    <td className={table.td}>
                      <Tag tone={STATUS_TONES[item.status] ?? 'neutral'}>{ENROLLMENT_STATUS_LABELS[item.status] ?? item.status}</Tag>
                      {item.awaitingReview && <span className="block text-xs text-amber-800">Waiting for review</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {/* Step one: pick the course. */}
      <StaffDialog
        open={picking}
        onClose={() => setPicking(false)}
        title="Assign a course"
        description="Choose a published course. Next, choose the trainees, the dates and the priority."
        footer={
          <>
            <StaffButton variant="secondary" onClick={() => setPicking(false)}>Cancel</StaffButton>
            <StaffButton disabled={!pickedId} onClick={continueWithCourse}>Continue</StaffButton>
          </>
        }
      >
        {catalogue.isPending && <LoadingState label="Loading courses…" />}
        {catalogue.isError && <ErrorMessage error={catalogue.error} onRetry={() => catalogue.refetch()} />}
        {catalogue.data && (
          <SelectField
            label="Course"
            placeholder={catalogue.data.items.length === 0 ? 'No published courses yet' : 'Choose a course'}
            options={catalogue.data.items.map((item) => ({ value: item.id, label: item.title }))}
            value={pickedId}
            onChange={(event) => setPickedId(event.target.value)}
          />
        )}
      </StaffDialog>
      {/* Step two: the trainees and the dates. key: a new form for each course. */}
      {course && <AssignCourseDialog key={course.id} open course={course} onClose={closeAssign} />}
    </div>
  );
}
