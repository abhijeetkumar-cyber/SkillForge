// useState keeps the open confirm dialog.
import { useState } from 'react';
// Link opens a course; useNavigate goes to the copy; useSearchParams keeps the filters in the address.
import { Link, useNavigate, useSearchParams } from 'react-router';
// useQuery loads the list; keepPreviousData keeps the old rows while new filters load.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { Archive, Copy, Eye, Pencil, Plus, RotateCcw, Search } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SelectField, StaffButton, StatCard, TextField, staffButtonClasses, staffToast, table } from '@/components/staff';
// The status label.
import CourseStatusTag from '@/components/trainer/CourseStatusTag';
// The course statuses and their words.
import { COURSE_STATUS, COURSE_STATUS_LABELS } from '@/constants/courses';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// cn joins class names; the table's own smallest width replaces the default one.
import { cn } from '@/lib/cn';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
// The builder service.
import { duplicateCourse, listManagedCourses, setCourseStatus } from '@/services/courseBuilderService';

// The options of the filter menus.
const STATUS_OPTIONS = Object.values(COURSE_STATUS).map((status) => ({ value: status, label: COURSE_STATUS_LABELS[status] }));
const ASSIGNED_OPTIONS = [
  { value: 'with', label: 'Assigned to trainees' },
  { value: 'without', label: 'Not assigned yet' },
];
const SORT_OPTIONS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'title', label: 'Name (A to Z)' },
  { value: 'assigned', label: 'Most assigned' },
];

/**
 * The course table of /workspace/courses for a trainer ("My courses": their own courses) or an
 * admin ("Courses": every course), with search, filters, sort and the row actions View, Edit,
 * Duplicate and Archive (or Restore). The service decides which courses each role gets.
 * isAdmin: true changes only the words of the page.
 */
export default function ManagedCoursesView({ isAdmin = false }) {
  // The page title of the role.
  const pageTitle = isAdmin ? 'Courses' : 'My courses';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const filters = {
    search: params.get('search') ?? '',
    status: params.get('status') ?? '',
    categoryId: params.get('category') ?? '',
    assigned: params.get('assigned') ?? '',
    sort: params.get('sort') ?? 'updated',
  };
  // The open confirm dialog: { action: 'archive' | 'restore', course } or null.
  const [confirm, setConfirm] = useState(null);
  const list = useQuery({ queryKey: queryKeys.managedCourses(filters), queryFn: () => listManagedCourses(filters), placeholderData: keepPreviousData });

  /** Change one filter in the address (empty values leave the address). */
  function setFilter(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  /** After a change: refresh every course list and the overview. */
  function refresh(courseId) {
    queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseLists });
    queryClient.invalidateQueries({ queryKey: queryKeys.trainerOverview });
    if (courseId) queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseAll(courseId) });
  }

  const duplicate = useMutation({
    mutationFn: duplicateCourse,
    onSuccess: (copy) => {
      refresh();
      staffToast.success(`Created “${copy.course.title}” as a draft.`);
      navigate(`/workspace/courses/${copy.course.id}/edit`);
    },
    onError: (error) => staffToast.error(error.message),
  });
  const changeStatus = useMutation({
    mutationFn: ({ course, status }) => setCourseStatus(course.id, status),
    onSuccess: (result, { status }) => {
      refresh(result.course.id);
      setConfirm(null);
      staffToast.success(status === COURSE_STATUS.ARCHIVED ? 'Course archived.' : 'Course restored.');
    },
  });

  const summary = list.data?.summary;
  const categoryOptions = (list.data?.categories ?? []).map((category) => ({ value: category.id, label: category.label }));
  const hasFilters = Boolean(filters.search || filters.status || filters.categoryId || filters.assigned);

  return (
    <div className="space-y-6">
      <title>{`${pageTitle} | SkillForge`}</title>
      <PageHeader
        title={pageTitle}
        description={
          isAdmin
            ? 'Every course of every trainer. Edit, publish, archive and assign them. Edits stay in a draft until they are published.'
            : 'Create, edit, publish and assign your courses. Edits stay in a draft until you publish them.'
        }
        actions={<Link to="/workspace/courses/new" className={staffButtonClasses()}><Plus className="size-4" aria-hidden="true" />Create course</Link>}
      />

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="All courses" value={summary.total} />
          <StatCard label="Published" value={summary.published} />
          <StatCard label="Drafts" value={summary.draft} />
          <StatCard label="Archived" value={summary.archived} />
          <StatCard label="Unpublished changes" value={summary.withChanges} />
        </div>
      )}

      <Panel padded={false}>
        {/* The toolbar: search, filters and sort. */}
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-zinc-400" aria-hidden="true" />
            <TextField aria-label="Search courses by name" type="search" placeholder="Search by course name" inputClassName="pl-9" defaultValue={filters.search} onChange={(event) => setFilter('search', event.target.value)} />
          </div>
          <SelectField aria-label="Category" placeholder="All categories" options={categoryOptions} value={filters.categoryId} onChange={(event) => setFilter('category', event.target.value)} />
          <SelectField aria-label="Status" placeholder="All statuses" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value)} />
          <SelectField aria-label="Assigned trainees" placeholder="Assigned or not" options={ASSIGNED_OPTIONS} value={filters.assigned} onChange={(event) => setFilter('assigned', event.target.value)} />
          <SelectField aria-label="Sort" options={SORT_OPTIONS} value={filters.sort} onChange={(event) => setFilter('sort', event.target.value === 'updated' ? '' : event.target.value)} />
        </div>

        {list.isPending && <LoadingState label="Loading your courses…" />}
        {list.isError && <div className="p-4"><ErrorMessage error={list.error} onRetry={() => list.refetch()} /></div>}
        {list.data && list.data.items.length === 0 && (
          hasFilters ? (
            <EmptyMessage title="No courses match these filters." action={<StaffButton variant="secondary" onClick={() => setParams({}, { replace: true })}>Clear filters</StaffButton>} />
          ) : (
            <EmptyMessage title="You have no courses yet." action={<Link to="/workspace/courses/new" className={staffButtonClasses()}>Create your first course</Link>}>
              A new course starts as a draft. Add modules, lessons and assessments, then publish it.
            </EmptyMessage>
          )
        )}
        {list.data && list.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[64rem]')}>
              <caption className="sr-only">Your courses</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={table.th}>Category</th>
                  <th scope="col" className={`${table.th} text-right`}>Modules</th>
                  <th scope="col" className={`${table.th} text-right`}>Lessons</th>
                  <th scope="col" className={`${table.th} text-right`}>Trainees</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={table.th}>Last updated</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((course) => (
                  <tr key={course.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={`/workspace/courses/${course.id}`} className="font-medium text-zinc-900 hover:text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-emerald-700">
                        {course.title}
                      </Link>
                      <p className="text-xs text-zinc-500">{course.levelLabel} · {course.assessmentCount} {course.assessmentCount === 1 ? 'assessment' : 'assessments'}</p>
                    </td>
                    <td className={table.td}>{course.categoryLabel}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.moduleCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.lessonCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>
                      {course.assignedCount}
                      {course.assignedCount > 0 && <span className="block text-xs text-zinc-500">{course.completedCount} done</span>}
                    </td>
                    <td className={table.td}><CourseStatusTag status={course.status} hasChanges={course.hasUnpublishedChanges} /></td>
                    <td className={table.td}>
                      <span title={formatDate(course.updatedAt)}>{formatRelative(course.updatedAt)}</span>
                    </td>
                    <td className={table.td}>
                      <div className="flex justify-end gap-1">
                        <Link to={`/workspace/courses/${course.id}`} className={staffButtonClasses({ variant: 'ghost', size: 'sm' })}>
                          <Eye className="size-4" aria-hidden="true" />View<span className="sr-only"> {course.title}</span>
                        </Link>
                        <Link to={`/workspace/courses/${course.id}/edit`} className={staffButtonClasses({ variant: 'secondary', size: 'sm' })}>
                          <Pencil className="size-4" aria-hidden="true" />Edit<span className="sr-only"> {course.title}</span>
                        </Link>
                        <StaffButton variant="ghost" size="icon" aria-label={`Duplicate ${course.title}`} title="Duplicate" loading={duplicate.isPending && duplicate.variables === course.id} onClick={() => duplicate.mutate(course.id)}>
                          {!(duplicate.isPending && duplicate.variables === course.id) && <Copy className="size-4" aria-hidden="true" />}
                        </StaffButton>
                        {course.status === COURSE_STATUS.PUBLISHED && (
                          <StaffButton variant="ghost" size="icon" aria-label={`Archive ${course.title}`} title="Archive" onClick={() => setConfirm({ action: 'archive', course })}>
                            <Archive className="size-4" aria-hidden="true" />
                          </StaffButton>
                        )}
                        {course.status === COURSE_STATUS.ARCHIVED && (
                          <StaffButton variant="ghost" size="icon" aria-label={`Restore ${course.title}`} title="Restore" onClick={() => setConfirm({ action: 'restore', course })}>
                            <RotateCcw className="size-4" aria-hidden="true" />
                          </StaffButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.action === 'archive' ? `Archive “${confirm.course.title}”?` : `Restore “${confirm?.course.title}”?`}
        confirmLabel={confirm?.action === 'archive' ? 'Archive course' : 'Restore course'}
        danger={confirm?.action === 'archive'}
        busy={changeStatus.isPending}
        error={changeStatus.error?.message}
        onClose={() => {
          setConfirm(null);
          changeStatus.reset();
        }}
        onConfirm={() => changeStatus.mutate({ course: confirm.course, status: confirm.action === 'archive' ? COURSE_STATUS.ARCHIVED : COURSE_STATUS.PUBLISHED })}
      >
        {confirm?.action === 'archive' ? (
          <p>Nobody can be assigned the course after this. The {confirm.course.assignedCount} trainees who have it keep it, with their progress and results.</p>
        ) : (
          <p>The course is published again and can be assigned.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
