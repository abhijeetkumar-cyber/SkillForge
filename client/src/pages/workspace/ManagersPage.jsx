// useState keeps the person in the edit dialog.
import { useState } from 'react';
// useQuery loads the managers.
import { useQuery } from '@tanstack/react-query';
// The edit icon.
import { Pencil } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, StaffButton, Tag, table } from '@/components/staff';
// The edit dialog of one user.
import UserEditDialog from '@/components/workspace/UserEditDialog';
// The role values.
import { ROLES } from '@/constants/roles';
// cn joins class names.
import { cn } from '@/lib/cn';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The staff list.
import { listStaff } from '@/services/workspaceService';

/**
 * Managers (/workspace/managers, admin): every manager with the size of the team and its trainees.
 * Edit opens the user dialog. A person moves to another team when the admin changes their manager.
 */
export default function ManagersPage() {
  const [editId, setEditId] = useState(null);
  const query = useQuery({ queryKey: wsKeys.staff(ROLES.MANAGER), queryFn: () => listStaff(ROLES.MANAGER) });

  return (
    <div className="space-y-6">
      <title>Managers | SkillForge</title>
      <PageHeader title="Managers" description="Every manager and their team. To move a person to another team, edit the person and change the manager." />
      <Panel padded={false}>
        {query.isPending && <LoadingState label="Loading managers…" />}
        {query.isError && (
          <div className="p-4">
            <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
          </div>
        )}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="No managers yet.">Invite a manager from Invitations.</EmptyMessage>}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[48rem]')}>
              <caption className="sr-only">Managers ({query.data.total})</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Manager</th>
                  <th scope="col" className={table.th}>Department</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={`${table.th} text-right`}>Team size</th>
                  <th scope="col" className={`${table.th} text-right`}>Trainees</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((manager) => (
                  <tr key={manager.id} className={table.row}>
                    <td className={table.td}>
                      <span className="font-medium text-zinc-900">{manager.name}</span>
                      <p className="text-xs break-all text-zinc-500">{manager.email}</p>
                    </td>
                    <td className={table.td}>{manager.department?.name ?? '—'}</td>
                    <td className={table.td}>
                      <Tag tone={manager.status === 'active' ? 'green' : 'neutral'}>{manager.status === 'active' ? 'Active' : 'Deactivated'}</Tag>
                    </td>
                    <td className={`${table.td} text-right tabular-nums`}>{manager.teamSize}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{manager.traineeCount}</td>
                    <td className={table.td}>
                      <div className="flex justify-end">
                        <StaffButton variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setEditId(manager.id)} aria-label={`Edit ${manager.name}`}>
                          Edit
                        </StaffButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <UserEditDialog userId={editId} onClose={() => setEditId(null)} />
    </div>
  );
}
