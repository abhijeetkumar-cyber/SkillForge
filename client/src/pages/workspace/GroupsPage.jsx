// Link opens a group.
import { Link } from 'react-router';
// useQuery loads the list; keepPreviousData keeps the old rows while new filters load.
import { keepPreviousData, useQuery } from '@tanstack/react-query';
// useState opens the create dialog.
import { useState } from 'react';
// The icon of the create button.
import { Plus } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, SearchField, SelectField, StaffButton, Tag, table } from '@/components/staff';
// The create and edit dialog of a group.
import GroupFormDialog from '@/components/workspace/GroupFormDialog';
// The role values (the page title changes for a trainer).
import { ROLES } from '@/constants/roles';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// The logged-in user.
import { useAuth } from '@/hooks/useAuth';
// Filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names; dates in words.
import { cn } from '@/lib/cn';
import { formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The group service.
import { listGroups } from '@/services/groupService';

// The options of the status filter.
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

/**
 * Groups (/workspace/groups): the groups of a trainer or a manager (an admin sees every group),
 * with search and an active or archived filter, and "Create group".
 */
export default function GroupsPage() {
  const { user } = useAuth();
  // status defaults to "active"; the address keeps both filters.
  const [filters, setFilter] = useUrlFilters({ search: '', status: 'active' });
  const [creating, setCreating] = useState(false);
  const query = useQuery({ queryKey: wsKeys.groups(filters), queryFn: () => listGroups(filters), placeholderData: keepPreviousData });
  // A trainer's sidebar calls the page "My groups".
  const title = user.role === ROLES.TRAINER ? 'My groups' : 'Groups';

  return (
    <div className="space-y-6">
      <title>{`${title} | SkillForge`}</title>
      <PageHeader
        title={title}
        description={
          user.role === ROLES.ADMIN
            ? 'Every group in the company. A group holds trainees, so courses can be assigned to all of them at once.'
            : 'Groups of the trainees you manage. Assign courses to a whole group at once; each trainee’s own path entries stay as they are.'
        }
        actions={<StaffButton leftIcon={Plus} onClick={() => setCreating(true)}>Create group</StaffButton>}
      />
      <Panel padded={false}>
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <SearchField label="Search groups" placeholder="Search by group name" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Status" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value === 'active' ? '' : event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading groups…" />}
        {query.isError && <div className="p-4"><ErrorMessage error={query.error} onRetry={() => query.refetch()} /></div>}
        {query.data && query.data.items.length === 0 && (
          <EmptyMessage
            title={filters.status === 'archived' ? 'No archived groups.' : 'No groups yet.'}
            action={filters.status !== 'archived' && <StaffButton leftIcon={Plus} onClick={() => setCreating(true)}>Create group</StaffButton>}
          >
            {filters.search ? 'No group matches the search.' : 'Make a group of trainees, then assign courses to all of them at once.'}
          </EmptyMessage>
        )}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[48rem]')}>
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Group</th>
                  <th scope="col" className={table.th}>Owner</th>
                  <th scope="col" className={`${table.th} text-right`}>Members</th>
                  <th scope="col" className={`${table.th} text-right`}>Courses</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={table.th}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((group) => (
                  <tr key={group.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.group(group.id)} className="font-medium text-zinc-900 hover:text-emerald-800 hover:underline">{group.name}</Link>
                      {group.description && <p className="max-w-md truncate text-xs text-zinc-500">{group.description}</p>}
                    </td>
                    <td className={table.td}>{group.owner?.name ?? '—'}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{group.memberCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{group.courseCount}</td>
                    <td className={table.td}><Tag tone={group.status === 'active' ? 'green' : 'neutral'}>{group.status === 'active' ? 'Active' : 'Archived'}</Tag></td>
                    <td className={table.td}>{group.updatedAt ? formatRelative(group.updatedAt) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <GroupFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}
