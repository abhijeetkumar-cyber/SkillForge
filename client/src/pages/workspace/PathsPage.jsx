// Link opens a trainee or the path editor.
import { Link } from 'react-router';
// useQuery loads the paths and the templates; keepPreviousData keeps the old rows while the search loads.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, SearchField, Tag, staffButtonClasses, table } from '@/components/staff';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// Filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names; dates in words.
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The learning path service.
import { listPathTemplates, listPaths } from '@/services/trainingPathService';

/**
 * Learning paths (/workspace/paths): the personal path of every trainee the viewer manages
 * (admin: every trainee), with how far each one is, and the path templates (one per career track).
 * A path is edited on the trainee's path page; templates are applied there too.
 */
export default function PathsPage() {
  const [filters, setFilter] = useUrlFilters({ search: '' });
  const paths = useQuery({ queryKey: wsKeys.paths(filters), queryFn: () => listPaths(filters), placeholderData: keepPreviousData });
  const templates = useQuery({ queryKey: wsKeys.templates, queryFn: listPathTemplates });

  return (
    <div className="space-y-6">
      <title>Learning paths | SkillForge</title>
      <PageHeader
        title="Learning paths"
        description="Each trainee has one personal path: the courses in order, top to bottom. Edit a path to add, remove or reorder courses, set dates and choose when each course opens."
      />
      <Panel title="Trainee paths" padded={false}>
        <div className="border-b border-zinc-200 p-4">
          <SearchField label="Search trainees" placeholder="Search by trainee name" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} className="max-w-md" />
        </div>
        {paths.isPending && <LoadingState label="Loading the paths…" />}
        {paths.isError && <div className="p-4"><ErrorMessage error={paths.error} onRetry={() => paths.refetch()} /></div>}
        {paths.data && paths.data.items.length === 0 && (
          <EmptyMessage title={filters.search ? 'No trainee matches the search.' : 'No trainees yet.'}>Paths show here for the trainees you manage.</EmptyMessage>
        )}
        {paths.data && paths.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[56rem]')}>
              <caption className="sr-only">Learning paths of your trainees</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainee</th>
                  <th scope="col" className={table.th}>Path</th>
                  <th scope="col" className={table.th}>Courses done</th>
                  <th scope="col" className={table.th}>Current course</th>
                  <th scope="col" className={table.th}>Changes</th>
                  <th scope="col" className={table.th}>Updated</th>
                  <th scope="col" className={table.th}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {paths.data.items.map((row) => (
                  <tr key={row.trainee.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.trainee(row.trainee.id)} className="font-medium text-zinc-900 hover:underline">{row.trainee.name}</Link>
                      <p className="text-xs text-zinc-500">{row.trainee.jobTitle}</p>
                    </td>
                    <td className={table.td}>{row.name}</td>
                    <td className={table.td}>
                      <span className="text-xs text-zinc-600 tabular-nums">{row.completedCount} of {row.courseCount}</span>
                      <ProgressMeter percent={row.courseCount === 0 ? 0 : Math.round((row.completedCount / row.courseCount) * 100)} label={`${row.trainee.name} path progress`} />
                    </td>
                    <td className={table.td}>{row.current?.title ?? (row.courseCount > 0 && row.completedCount === row.courseCount ? 'All done' : '—')}</td>
                    <td className={table.td}>{row.hasDraft ? <Tag tone="amber">Unpublished draft</Tag> : <span className="text-zinc-500">Published</span>}</td>
                    <td className={table.td}>{row.updatedAt ? formatRelative(row.updatedAt) : '—'}</td>
                    <td className={`${table.td} text-right`}>
                      <Link to={wsPath.traineePath(row.trainee.id)} className={staffButtonClasses({ variant: 'secondary', size: 'sm' })} aria-label={`Edit the path of ${row.trainee.name}`}>
                        Edit path
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel
        title="Path templates"
        description="One template per career track. Open a trainee’s path and choose “Apply template” to add the template’s published courses to the end of that path."
        padded={false}
      >
        {templates.isPending && <LoadingState label="Loading the templates…" />}
        {templates.isError && <div className="p-4"><ErrorMessage error={templates.error} onRetry={() => templates.refetch()} /></div>}
        {templates.data && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[44rem]')}>
              <caption className="sr-only">Path templates</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Template</th>
                  <th scope="col" className={`${table.th} text-right`}>Published courses</th>
                  <th scope="col" className={`${table.th} text-right`}>Planned courses</th>
                </tr>
              </thead>
              <tbody>
                {templates.data.items.map((template) => (
                  <tr key={template.id} className={table.row}>
                    <td className={table.td}>
                      <p className="font-medium text-zinc-900">{template.name}</p>
                      <p className="max-w-xl text-xs text-zinc-500">{template.summary}</p>
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{template.courses.length}</td>
                    <td className={`${table.td} text-right tabular-nums`} title="Courses of the track that are not built yet">{template.plannedTitles?.length ?? 0}</td>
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
