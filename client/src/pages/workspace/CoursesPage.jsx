// useState keeps the course of the open "Assign" dialog.
import { useState } from 'react';
// useQuery loads the catalogue; keepPreviousData keeps the old rows while new filters load.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The assign icon.
import { UserPlus } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SearchField, SelectField, StaffButton, table } from '@/components/staff';
// The dialog that assigns one course to one or more trainees.
import AssignCourseDialog from '@/components/trainer/AssignCourseDialog';
// The role values.
import { ROLES } from '@/constants/roles';
// The logged-in user.
import { useAuth } from '@/hooks/useAuth';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The published course catalogue with counts.
import { listCatalogue } from '@/services/workspaceService';
// The course table of trainers and admins.
import ManagedCoursesView from '@/pages/workspace/courses/ManagedCoursesView';

/**
 * Courses (/workspace/courses). A trainer gets "My courses" and an admin every course (the course
 * table with edit, publish and archive). A manager does not build courses: they get the published
 * catalogue and assign courses to their trainees from it.
 */
export default function CoursesPage() {
  const { user } = useAuth();
  if (user.role === ROLES.MANAGER) return <CatalogueView />;
  return <ManagedCoursesView isAdmin={user.role === ROLES.ADMIN} />;
}

/** The published courses with how many of the manager's trainees have each one, and "Assign". */
function CatalogueView() {
  const [filters, setFilter] = useUrlFilters({ search: '', categoryId: '' });
  // The course of the open "Assign" dialog, or null.
  const [assigning, setAssigning] = useState(null);
  const query = useQuery({ queryKey: wsKeys.catalogue(filters), queryFn: () => listCatalogue(filters), placeholderData: keepPreviousData });
  const categoryOptions = (query.data?.categories ?? []).map((category) => ({ value: category.id, label: category.label }));

  return (
    <div className="space-y-6">
      <title>Courses | SkillForge</title>
      <PageHeader title="Courses" description="The published courses. Assign a course to one or more of your trainees; trainers build and change the courses." />
      <Panel padded={false}>
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <SearchField label="Search courses" placeholder="Search by title or description" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Category" placeholder="All categories" options={categoryOptions} value={filters.categoryId} onChange={(event) => setFilter('categoryId', event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading the courses…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="No courses match.">Change the search or the category.</EmptyMessage>}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[52rem]')}>
              <caption className="sr-only">Published courses</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={table.th}>Category</th>
                  <th scope="col" className={table.th}>Trainer</th>
                  <th scope="col" className={`${table.th} text-right`}>Length</th>
                  <th scope="col" className={`${table.th} text-right`}>Your trainees</th>
                  <th scope="col" className={`${table.th} text-right`}>Completed</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((course) => (
                  <tr key={course.id} className={table.row}>
                    <td className={table.td}>
                      <p className="font-medium text-zinc-900">{course.title}</p>
                      <p className="line-clamp-1 text-xs text-zinc-500">{course.description}</p>
                    </td>
                    <td className={table.td}>{course.categoryLabel}</td>
                    <td className={table.td}>{course.trainer?.name ?? '—'}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.durationMinutes} min</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.assignedCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.completedCount}</td>
                    <td className={`${table.td} text-right`}>
                      {course.permissions.canAssign && (
                        <StaffButton variant="secondary" size="sm" leftIcon={UserPlus} onClick={() => setAssigning(course)}>
                          Assign
                        </StaffButton>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {/* key: a new dialog (new form) for each course. */}
      {assigning && <AssignCourseDialog key={assigning.id} open course={assigning} onClose={() => setAssigning(null)} />}
    </div>
  );
}
