// Link opens the editor.
import { Link } from 'react-router';
// useQuery loads the course list.
import { useQuery } from '@tanstack/react-query';
// The icons.
import { Pencil, Plus } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, staffButtonClasses, table } from '@/components/staff';
// The status label of a course.
import CourseStatusTag from '@/components/trainer/CourseStatusTag';
// The course statuses.
import { COURSE_STATUS } from '@/constants/courses';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatRelative } from '@/lib/dates';
// The query keys of the course builder.
import { queryKeys } from '@/lib/queryClient';
// The course builder service.
import { listManagedCourses } from '@/services/courseBuilderService';

// The filters of the list: every course (not archived) sorted by the last change.
const FILTERS = { sort: 'updated' };

/**
 * Course builder (/workspace/builder): where a trainer starts building. "Create course", and the
 * work in progress: courses never published (drafts) and published courses with unpublished
 * changes. Each row opens the editor. The full course table is on Courses.
 */
export default function CourseBuilderPage() {
  const query = useQuery({ queryKey: queryKeys.managedCourses(FILTERS), queryFn: () => listManagedCourses(FILTERS) });
  // Work in progress: a draft course, or a live course with a draft of changes.
  const inProgress = (query.data?.items ?? []).filter((course) => course.status === COURSE_STATUS.DRAFT || course.hasUnpublishedChanges);

  return (
    <div className="space-y-6">
      <title>Course builder | SkillForge</title>
      <PageHeader
        title="Course builder"
        description="Build a course in modules, lessons and assessments. Every course ends with a final quiz and a final assignment. Trainees see nothing until you publish."
        actions={
          <Link to={wsPath.courseNew} className={staffButtonClasses()}>
            <Plus className="size-4" aria-hidden="true" />
            Create course
          </Link>
        }
      />
      <Panel title="Work in progress" description="Drafts and published courses with changes that are not published yet." padded={false}>
        {query.isPending && <LoadingState label="Loading your courses…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && inProgress.length === 0 && (
          <EmptyMessage title="Nothing in progress." action={<Link to={wsPath.courseNew} className={staffButtonClasses()}>Create course</Link>}>
            Every course is published with no open changes.
          </EmptyMessage>
        )}
        {inProgress.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[44rem]')}>
              <caption className="sr-only">Courses in progress</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={`${table.th} text-right`}>Modules</th>
                  <th scope="col" className={`${table.th} text-right`}>Lessons</th>
                  <th scope="col" className={`${table.th} text-right`}>Assessments</th>
                  <th scope="col" className={table.th}>Last change</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {inProgress.map((course) => (
                  <tr key={course.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.course(course.id)} className="font-medium text-zinc-900 hover:underline">{course.title}</Link>
                      <p className="text-xs text-zinc-500">{course.categoryLabel}</p>
                    </td>
                    <td className={table.td}>
                      {/* hasChanges adds "Unpublished changes" to a published course. */}
                      <CourseStatusTag status={course.status} hasChanges={course.hasUnpublishedChanges} />
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.moduleCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.lessonCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.assessmentCount}</td>
                    <td className={table.td}>{course.updatedAt ? formatRelative(course.updatedAt) : '—'}</td>
                    <td className={`${table.td} text-right`}>
                      <Link to={wsPath.courseEdit(course.id)} className={staffButtonClasses({ variant: 'secondary', size: 'sm' })}>
                        <Pencil className="size-4" aria-hidden="true" />
                        Continue editing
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
