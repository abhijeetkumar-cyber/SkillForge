// useState keeps the person in the edit dialog.
import { useState } from 'react';
// useQuery loads the trainers.
import { useQuery } from '@tanstack/react-query';
// The edit icon.
import { Pencil } from 'lucide-react';
// The plain kit.
import { EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, StaffButton, Tag, table } from '@/components/staff';
// The edit dialog of one user (admin).
import UserEditDialog from '@/components/workspace/UserEditDialog';
// The role values.
import { ROLES } from '@/constants/roles';
// The logged-in user (the columns depend on the role).
import { useAuth } from '@/hooks/useAuth';
// cn joins class names.
import { cn } from '@/lib/cn';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The staff list.
import { listStaff } from '@/services/workspaceService';

/**
 * Trainers (/workspace/trainers): admins and managers.
 * Admin: every trainer with trainees, published courses, groups and work to review; Edit opens the user dialog.
 * Manager: the active trainers, with how many of the manager's own trainees each one trains (read only;
 * the manager changes a trainee's trainer on the trainee's profile).
 */
export default function TrainersPage() {
  const { user } = useAuth();
  const isAdmin = user.role === ROLES.ADMIN;
  const [editId, setEditId] = useState(null);
  const query = useQuery({ queryKey: wsKeys.staff(ROLES.TRAINER), queryFn: () => listStaff(ROLES.TRAINER) });

  return (
    <div className="space-y-6">
      <title>Trainers | SkillForge</title>
      <PageHeader
        title="Trainers"
        description={isAdmin ? 'Every trainer, their trainees, courses, groups and the work waiting for their review.' : 'The trainers of the company. Choose a trainee’s trainer on the trainee’s profile.'}
      />
      <Panel padded={false}>
        {query.isPending && <LoadingState label="Loading trainers…" />}
        {query.isError && (
          <div className="p-4">
            <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
          </div>
        )}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="No trainers yet.">{isAdmin ? 'Invite a trainer from Invitations.' : 'Ask an admin to invite a trainer.'}</EmptyMessage>}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, isAdmin ? 'min-w-[60rem]' : 'min-w-[44rem]')}>
              <caption className="sr-only">Trainers ({query.data.total})</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainer</th>
                  <th scope="col" className={table.th}>Department</th>
                  {isAdmin && <th scope="col" className={table.th}>Status</th>}
                  {!isAdmin && <th scope="col" className={`${table.th} text-right`}>Your trainees</th>}
                  <th scope="col" className={`${table.th} text-right`}>{isAdmin ? 'Trainees' : 'All trainees'}</th>
                  <th scope="col" className={`${table.th} text-right`}>Published courses</th>
                  {isAdmin && <th scope="col" className={`${table.th} text-right`}>Groups</th>}
                  {isAdmin && <th scope="col" className={`${table.th} text-right`}>To review</th>}
                  {isAdmin && <th scope="col" className={`${table.th} text-right`}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((trainer) => (
                  <tr key={trainer.id} className={table.row}>
                    <td className={table.td}>
                      <span className="font-medium text-zinc-900">{trainer.name}</span>
                      <p className="text-xs break-all text-zinc-500">{isAdmin ? trainer.email : trainer.jobTitle}</p>
                    </td>
                    <td className={table.td}>{trainer.department?.name ?? '—'}</td>
                    {isAdmin && (
                      <td className={table.td}>
                        <Tag tone={trainer.status === 'active' ? 'green' : 'neutral'}>{trainer.status === 'active' ? 'Active' : 'Deactivated'}</Tag>
                      </td>
                    )}
                    {!isAdmin && <td className={`${table.td} text-right tabular-nums`}>{trainer.myTraineeCount}</td>}
                    <td className={`${table.td} text-right tabular-nums`}>{trainer.traineeCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{trainer.courseCount}</td>
                    {isAdmin && <td className={`${table.td} text-right tabular-nums`}>{trainer.groupCount}</td>}
                    {isAdmin && <td className={`${table.td} text-right tabular-nums`}>{trainer.pendingReviews}</td>}
                    {isAdmin && (
                      <td className={table.td}>
                        <div className="flex justify-end">
                          <StaffButton variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setEditId(trainer.id)} aria-label={`Edit ${trainer.name}`}>
                            Edit
                          </StaffButton>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {/* Only the admin edits users. */}
      {isAdmin && <UserEditDialog userId={editId} onClose={() => setEditId(null)} />}
    </div>
  );
}
