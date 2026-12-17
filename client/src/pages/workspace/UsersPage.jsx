// useState keeps the open dialogs.
import { useState } from 'react';
// Link opens a trainee profile and the invitations page.
import { Link } from 'react-router';
// useQuery loads the lists; useMutation changes a user; keepPreviousData keeps old rows while new filters load.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { Pencil, Send, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
// The plain kit.
import {
  ConfirmDialog,
  EmptyMessage,
  ErrorMessage,
  LoadingState,
  PageHeader,
  Panel,
  SearchField,
  SelectField,
  StaffButton,
  StatCard,
  Tag,
  staffButtonClasses,
  staffToast,
  table,
} from '@/components/staff';
// The edit dialog of one user.
import UserEditDialog from '@/components/workspace/UserEditDialog';
// The "Add account" dialog: an account without an invite, with a password the admin sets.
import CreateAccountDialog from '@/components/workspace/CreateAccountDialog';
// The role values and their words.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// The filters in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate } from '@/lib/dates';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The services.
import { deleteUser, listUsers, setUserStatus } from '@/services/adminUserService';
import { listDepartmentDetails } from '@/services/organisationService';

// The options of the role and status filters.
const ROLE_OPTIONS = [ROLES.EMPLOYEE, ROLES.MANAGER, ROLES.TRAINER, ROLES.ADMIN].map((role) => ({ value: role, label: ROLE_LABELS[role] }));
const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'deactivated', label: 'Deactivated' },
];

/**
 * User management (/workspace/users, admin): every account in one table with search and filters
 * (in the address). Edit opens a dialog; Deactivate and Reactivate ask first. Delete shows only for
 * an account with no history (the service decides: permissions.canDelete) — others are deactivated.
 */
export default function UsersPage() {
  const queryClient = useQueryClient();
  const [filters, setFilter] = useUrlFilters({ search: '', role: '', departmentId: '', status: '' });
  // The person in the edit dialog, and the row of the status or delete question.
  const [editId, setEditId] = useState(null);
  // true while the "Add account" dialog is open.
  const [adding, setAdding] = useState(false);
  const [statusTarget, setStatusTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const query = useQuery({ queryKey: wsKeys.users(filters), queryFn: () => listUsers(filters), placeholderData: keepPreviousData });
  const departments = useQuery({ queryKey: wsKeys.departments, queryFn: listDepartmentDetails });

  // Deactivate or reactivate one person.
  const changeStatus = useMutation({
    mutationFn: ({ id, status }) => setUserStatus(id, status),
    onSuccess: (person) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(person.status === 'active' ? `${person.name} can log in again.` : `${person.name} is deactivated.`);
      setStatusTarget(null);
    },
  });
  // Delete an account with no history.
  const remove = useMutation({
    mutationFn: (id) => deleteUser(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`${deleteTarget?.name ?? 'The account'} was deleted.`);
      setDeleteTarget(null);
    },
  });

  /** Close the status question and forget a failed try. */
  function closeStatus() {
    changeStatus.reset();
    setStatusTarget(null);
  }

  /** Close the delete question and forget a failed try. */
  function closeDelete() {
    remove.reset();
    setDeleteTarget(null);
  }

  const departmentOptions = (departments.data?.items ?? []).map((item) => ({ value: item.id, label: item.name }));
  const counts = query.data?.counts;
  const deactivating = statusTarget?.status === 'active';

  return (
    <div className="space-y-6">
      <title>User management | SkillForge</title>
      <PageHeader
        title="User management"
        description="Every account: role, department, manager and trainer. New people join through an invitation, or you add the account with a password."
        actions={
          <div className="flex flex-wrap gap-2">
            {/* An account at once, with a password the admin sets (no email needed). */}
            <StaffButton variant="secondary" leftIcon={UserPlus} onClick={() => setAdding(true)}>
              Add account
            </StaffButton>
            <Link to={wsPath.invitations} className={staffButtonClasses()}>
              <Send className="size-4" aria-hidden="true" />
              Invite people
            </Link>
          </div>
        }
      />
      {counts && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <StatCard label="Active accounts" value={counts.active} />
          <StatCard label="Deactivated" value={counts.deactivated} />
        </div>
      )}
      <Panel padded={false}>
        {/* The filters: search, role, department and status. */}
        <div className="grid grid-cols-1 gap-3 border-b border-zinc-200 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <SearchField label="Search users" placeholder="Search by name, email, ID or job" defaultValue={filters.search} onChange={(value) => setFilter('search', value)} />
          <SelectField aria-label="Role" placeholder="All roles" options={ROLE_OPTIONS} value={filters.role} onChange={(event) => setFilter('role', event.target.value)} />
          <SelectField aria-label="Department" placeholder="All departments" options={departmentOptions} value={filters.departmentId} onChange={(event) => setFilter('departmentId', event.target.value)} />
          <SelectField aria-label="Status" placeholder="All statuses" options={STATUS_OPTIONS} value={filters.status} onChange={(event) => setFilter('status', event.target.value)} />
        </div>
        {query.isPending && <LoadingState label="Loading users…" />}
        {query.isError && (
          <div className="p-4">
            <ErrorMessage error={query.error} onRetry={() => query.refetch()} />
          </div>
        )}
        {query.data && query.data.items.length === 0 && <EmptyMessage title="No users match these filters.">Change the search or the filters.</EmptyMessage>}
        {query.data && query.data.items.length > 0 && (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[60rem]')}>
              <caption className="sr-only">Users ({query.data.total})</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Name</th>
                  <th scope="col" className={table.th}>Role</th>
                  <th scope="col" className={table.th}>Department</th>
                  <th scope="col" className={table.th}>Status</th>
                  <th scope="col" className={table.th}>Joined</th>
                  <th scope="col" className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((person) => (
                  <tr key={person.id} className={table.row}>
                    <td className={table.td}>
                      {/* Trainees have a workspace profile; staff do not. */}
                      {person.role === ROLES.EMPLOYEE ? (
                        <Link to={wsPath.trainee(person.id)} className="font-medium text-zinc-900 hover:underline">{person.name}</Link>
                      ) : (
                        <span className="font-medium text-zinc-900">{person.name}</span>
                      )}
                      <p className="text-xs break-all text-zinc-500">{person.email}</p>
                    </td>
                    <td className={table.td}>
                      {ROLE_LABELS[person.role]}
                      <p className="text-xs text-zinc-500">{person.jobTitle}</p>
                    </td>
                    <td className={table.td}>{person.department?.name ?? '—'}</td>
                    <td className={table.td}>
                      <Tag tone={person.status === 'active' ? 'green' : 'neutral'}>{person.status === 'active' ? 'Active' : 'Deactivated'}</Tag>
                    </td>
                    <td className={`${table.td} whitespace-nowrap`}>{person.createdAt ? formatDate(person.createdAt) : '—'}</td>
                    <td className={table.td}>
                      <div className="flex justify-end gap-1.5">
                        <StaffButton variant="secondary" size="sm" leftIcon={Pencil} onClick={() => setEditId(person.id)} aria-label={`Edit ${person.name}`}>
                          Edit
                        </StaffButton>
                        <StaffButton
                          variant={person.status === 'active' ? 'secondary' : 'ghost'}
                          size="sm"
                          leftIcon={person.status === 'active' ? UserX : UserCheck}
                          onClick={() => setStatusTarget(person)}
                          aria-label={`${person.status === 'active' ? 'Deactivate' : 'Reactivate'} ${person.name}`}
                        >
                          {person.status === 'active' ? 'Deactivate' : 'Reactivate'}
                        </StaffButton>
                        {/* Only an account with no history can be deleted. */}
                        {person.permissions?.canDelete && (
                          <StaffButton variant="danger" size="sm" leftIcon={Trash2} onClick={() => setDeleteTarget(person)} aria-label={`Delete ${person.name}`}>
                            Delete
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

      <UserEditDialog userId={editId} onClose={() => setEditId(null)} />
      <CreateAccountDialog open={adding} onClose={() => setAdding(false)} />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={deactivating ? `Deactivate ${statusTarget?.name}?` : `Reactivate ${statusTarget?.name}?`}
        confirmLabel={deactivating ? 'Deactivate' : 'Reactivate'}
        danger={deactivating}
        busy={changeStatus.isPending}
        error={changeStatus.error?.message}
        onConfirm={() => changeStatus.mutate({ id: statusTarget.id, status: deactivating ? 'deactivated' : 'active' })}
        onClose={closeStatus}
      >
        {deactivating ? (
          <p>The person cannot log in any more. Their courses, work and history stay, and you can reactivate the account later.</p>
        ) : (
          <p>The person can log in again with their password.</p>
        )}
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name}?`}
        confirmLabel="Delete account"
        danger
        busy={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate(deleteTarget.id)}
        onClose={closeDelete}
      >
        <p>This account has no training history, so it can be deleted. You cannot undo this.</p>
      </ConfirmDialog>
    </div>
  );
}
