// useState keeps the open dialog.
import { useState } from 'react';
// Link goes to the editor; useNavigate goes to a copy or back to the list; useParams reads the course id.
import { Link, useNavigate, useParams } from 'react-router';
// useQuery loads the course and its assignments; useMutation changes the status; useQueryClient refreshes.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { Archive, Copy, Eye, Pencil, RotateCcw, Trash2, UserPlus } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, StaffButton, StatCard, Tag, staffButtonClasses, staffToast, table } from '@/components/staff';
// The status label and the assign dialog.
import AssignCourseDialog from '@/components/trainer/AssignCourseDialog';
import CourseStatusTag from '@/components/trainer/CourseStatusTag';
// The activity icons and words.
import { ACTIVITY_ICONS } from '@/components/learning/learningIcons';
import { ACTIVITY_TYPE_LABELS } from '@/constants/learning';
// The course statuses and the enrollment words.
import { COURSE_STATUS } from '@/constants/courses';
import { ENROLLMENT_STATUS_LABELS } from '@/constants/training';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// cn joins class names; the table's own smallest width replaces the default one.
import { cn } from '@/lib/cn';
// The query keys.
import { queryKeys } from '@/lib/queryClient';
// The services.
import { deleteCourse, duplicateCourse, getCourseForEdit, setCourseStatus } from '@/services/courseBuilderService';
import { listCourseAssignments } from '@/services/enrollmentService';

/**
 * The course page of a trainer (/workspace/courses/:courseId): the published course as trainees see it,
 * its numbers and its assignments. Edit Course opens the editor. Duplicate, archive, restore and delete are here too.
 */
export default function CoursePage() {
  const { courseId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The open dialog: 'assign' | 'archive' | 'restore' | 'delete' | null.
  const [dialog, setDialog] = useState(null);
  const query = useQuery({ queryKey: queryKeys.managedCourse(courseId, 'live'), queryFn: () => getCourseForEdit(courseId, { version: 'live' }) });
  const assignments = useQuery({ queryKey: queryKeys.courseAssignments(courseId), queryFn: () => listCourseAssignments(courseId) });
  // A course that was never published has its content only in the draft: show that one.
  const neverPublished = query.data?.course.status === COURSE_STATUS.DRAFT;
  const draftQuery = useQuery({ queryKey: queryKeys.managedCourse(courseId, 'draft'), queryFn: () => getCourseForEdit(courseId), enabled: neverPublished });

  /** Refresh every page of this course and the lists. */
  function refresh() {
    queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseAll(courseId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.managedCourseLists });
    queryClient.invalidateQueries({ queryKey: queryKeys.trainerOverview });
  }
  const changeStatus = useMutation({
    mutationFn: (status) => setCourseStatus(courseId, status),
    onSuccess: (_, status) => {
      refresh();
      setDialog(null);
      staffToast.success(status === COURSE_STATUS.ARCHIVED ? 'Course archived.' : status === COURSE_STATUS.PUBLISHED ? 'Course restored.' : 'Course moved back to draft.');
    },
  });
  const duplicate = useMutation({
    mutationFn: () => duplicateCourse(courseId),
    onSuccess: (copy) => {
      refresh();
      staffToast.success(`Created “${copy.course.title}” as a draft.`);
      navigate(`/workspace/courses/${copy.course.id}/edit`);
    },
    onError: (error) => staffToast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: () => deleteCourse(courseId),
    onSuccess: () => {
      refresh();
      staffToast.success('Course deleted.');
      navigate('/workspace/courses', { replace: true });
    },
  });

  if (query.isPending) return <LoadingState label="Loading the course…" />;
  if (query.isError) return <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="The course could not be loaded." />;
  const view = neverPublished && draftQuery.data ? draftQuery.data : query.data;
  const { course, modules, draft, permissions } = view;
  const isUnpublished = neverPublished;
  const closeDialog = () => {
    setDialog(null);
    changeStatus.reset();
    remove.reset();
  };

  return (
    <div className="space-y-6">
      <title>{`${course.title} | SkillForge`}</title>
      <PageHeader
        title={course.title}
        description={course.description}
        back={{ to: '/workspace/courses', label: 'Courses' }}
        meta={
          <>
            <CourseStatusTag status={course.status} hasChanges={draft.exists} />
            <Tag>{course.categoryLabel}</Tag>
            <Tag>{course.levelLabel}</Tag>
            {course.tags?.map((tag) => <Tag key={tag} tone="blue">{tag}</Tag>)}
          </>
        }
        actions={
          <>
            <Link to={`/workspace/courses/${courseId}/edit`} className={staffButtonClasses()}>
              <Pencil className="size-4" aria-hidden="true" />Edit course
            </Link>
            <Link to={`/workspace/courses/${courseId}/preview`} className={staffButtonClasses({ variant: 'secondary' })}>
              <Eye className="size-4" aria-hidden="true" />Preview
            </Link>
            {permissions.canAssign && <StaffButton variant="secondary" leftIcon={UserPlus} onClick={() => setDialog('assign')}>Assign course</StaffButton>}
            <StaffButton variant="secondary" leftIcon={Copy} loading={duplicate.isPending} onClick={() => duplicate.mutate()}>Duplicate</StaffButton>
            {permissions.canArchive && <StaffButton variant="ghost" leftIcon={Archive} onClick={() => setDialog('archive')}>Archive</StaffButton>}
            {permissions.canRestore && <StaffButton variant="ghost" leftIcon={RotateCcw} onClick={() => setDialog('restore')}>Restore</StaffButton>}
            {permissions.canDelete && <StaffButton variant="danger" leftIcon={Trash2} onClick={() => setDialog('delete')}>Delete</StaffButton>}
          </>
        }
      />

      {draft.exists && !isUnpublished && (
        <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
          This course has {draft.changes.length} unpublished {draft.changes.length === 1 ? 'change' : 'changes'} (last {formatRelative(draft.updatedAt)}). This page shows the published version.{' '}
          <Link to={`/workspace/courses/${courseId}/edit`} className="font-medium underline">Continue editing</Link>
        </p>
      )}
      {isUnpublished && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This course is a draft. Trainees cannot see it, and it cannot be assigned until you publish it from the editor.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Modules" value={course.moduleCount} />
        <StatCard label="Lessons" value={course.lessonCount} />
        <StatCard label="Assessments" value={course.assessmentCount} />
        <StatCard label="Assigned trainees" value={view.assignments.total} hint={`${view.assignments.completed} completed`} />
        <StatCard label="Last published" value={course.lastPublishedAt ? formatDate(course.lastPublishedAt) : 'Never'} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Course outline" description={isUnpublished ? 'The draft. Trainees see nothing until you publish.' : 'The published version.'} padded={false}>
          {modules.length === 0 ? (
            <EmptyMessage title="No modules yet." action={<Link to={`/workspace/courses/${courseId}/edit`} className={staffButtonClasses({ variant: 'secondary' })}>Open the editor</Link>} />
          ) : (
            <ol className="divide-y divide-zinc-100">
              {modules.map((module, index) => (
                <li key={module.id} className="px-5 py-3">
                  <p className="font-medium text-zinc-900">{module.isFinal ? module.title : `${index + 1}. ${module.title}`}</p>
                  {module.description && <p className="text-sm text-zinc-600">{module.description}</p>}
                  <ul className="mt-2 space-y-1">
                    {module.activities.map((activity) => {
                      const Icon = ACTIVITY_ICONS[activity.type];
                      return (
                        <li key={activity.id} className="flex items-center gap-2 text-sm text-zinc-700">
                          <Icon className="size-4 shrink-0 text-zinc-500" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{activity.title}</span>
                          <span className="text-xs text-zinc-500">{ACTIVITY_TYPE_LABELS[activity.type]} · {activity.minutes} min{activity.materials.length > 0 ? ` · ${activity.materials.length} materials` : ''}</span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Assigned trainees" actions={permissions.canAssign && <StaffButton variant="secondary" size="sm" leftIcon={UserPlus} onClick={() => setDialog('assign')}>Assign</StaffButton>} padded={false}>
          {assignments.isPending && <LoadingState />}
          {assignments.isError && <div className="p-4"><ErrorMessage error={assignments.error} onRetry={() => assignments.refetch()} /></div>}
          {assignments.data && assignments.data.items.length === 0 && <EmptyMessage title="Nobody has this course yet.">{permissions.canAssign ? 'Use “Assign course” to give it to your trainees.' : 'Publish the course to assign it.'}</EmptyMessage>}
          {assignments.data && assignments.data.items.length > 0 && (
            <div className={table.wrap}>
              <table className={cn(table.table, 'min-w-[36rem]')}>
                <thead>
                  <tr>
                    <th scope="col" className={table.th}>Trainee</th>
                    <th scope="col" className={table.th}>Status</th>
                    <th scope="col" className={table.th}>Progress</th>
                    <th scope="col" className={table.th}>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.data.items.map((item) => (
                    <tr key={item.id} className={table.row}>
                      <td className={table.td}>
                        <Link to={`/workspace/trainees/${item.trainee.id}`} className="font-medium hover:underline">{item.trainee.name}</Link>
                        <p className="text-xs text-zinc-500">{[item.trainee.employeeId, item.trainee.department?.name].filter(Boolean).join(' · ')}</p>
                      </td>
                      <td className={table.td}>
                        <span className="flex flex-wrap gap-1">
                          <Tag tone={item.status === 'completed' ? 'green' : 'neutral'}>{ENROLLMENT_STATUS_LABELS[item.status]}</Tag>
                          {item.awaitingReview && <Tag tone="blue">Waiting for review</Tag>}
                          {item.isOverdue && <Tag tone="red">Overdue</Tag>}
                        </span>
                      </td>
                      <td className={table.td}><ProgressMeter percent={item.progressPercent} label={`${item.trainee.name} progress`} /></td>
                      <td className={table.td}>{item.dueDate ? formatDate(item.dueDate) : 'No due date'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {permissions.canAssign && <AssignCourseDialog open={dialog === 'assign'} course={course} onClose={() => setDialog(null)} />}
      <ConfirmDialog open={dialog === 'archive'} title="Archive this course?" confirmLabel="Archive course" danger busy={changeStatus.isPending} error={changeStatus.error?.message} onClose={closeDialog} onConfirm={() => changeStatus.mutate(COURSE_STATUS.ARCHIVED)}>
        <p>Nobody can be assigned the course after this. Trainees who have it keep it, with their progress and results. You can restore it later.</p>
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'restore'} title="Restore this course?" confirmLabel="Restore course" busy={changeStatus.isPending} error={changeStatus.error?.message} onClose={closeDialog} onConfirm={() => changeStatus.mutate(COURSE_STATUS.PUBLISHED)}>
        <p>The course is published again and can be assigned.</p>
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'delete'} title="Delete this course?" confirmLabel="Delete course" danger busy={remove.isPending} error={remove.error?.message} onClose={closeDialog} onConfirm={() => remove.mutate()}>
        <p>The draft course, its modules, lessons, assessments and files are deleted. This cannot be undone.</p>
      </ConfirmDialog>
    </div>
  );
}
