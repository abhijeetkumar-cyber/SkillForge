// Link opens a trainee or the wizard; useParams reads the group id.
import { Link, useParams } from 'react-router';
// useState opens the dialogs.
import { useState } from 'react';
// useQuery loads the group; useMutation archives or restores; useQueryClient refreshes the lists.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons of the actions.
import { Archive, ArchiveRestore, BookPlus, Pencil } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, ProgressMeter, StaffButton, StatCard, Tag, staffButtonClasses, staffToast, table } from '@/components/staff';
// The create and edit dialog of a group.
import GroupFormDialog from '@/components/workspace/GroupFormDialog';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names.
import { cn } from '@/lib/cn';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The group service.
import { getGroup, setGroupStatus } from '@/services/groupService';

/**
 * One group (/workspace/groups/:groupId): its members with their progress in the group's courses,
 * the courses the group got, and the actions Edit, Assign courses and Archive or Restore.
 */
export default function GroupPage() {
  const { groupId } = useParams();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  // 'archived' or 'active' while the confirm dialog asks; null when closed.
  const [statusTarget, setStatusTarget] = useState(null);
  const query = useQuery({ queryKey: wsKeys.group(groupId), queryFn: () => getGroup(groupId) });
  const changeStatus = useMutation({
    mutationFn: (status) => setGroupStatus(groupId, status),
    onSuccess: (group) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(group.status === 'archived' ? 'Group archived. Its members keep their courses.' : 'Group restored.');
      setStatusTarget(null);
    },
  });

  if (query.isPending) return <LoadingState label="Loading the group…" />;
  if (query.isError) return <ErrorMessage error={query.error} onRetry={() => query.refetch()} title="This group could not be loaded." />;

  const { group, members, courses, permissions } = query.data;
  const archived = group.status === 'archived';
  return (
    <div className="space-y-6">
      <title>{`${group.name} | SkillForge`}</title>
      <PageHeader
        title={group.name}
        description={group.description || 'No description.'}
        back={{ to: wsPath.groups, label: 'Groups' }}
        meta={
          <>
            <Tag tone={archived ? 'neutral' : 'green'}>{archived ? 'Archived' : 'Active'}</Tag>
            <span className="text-sm text-zinc-600">Owner: {group.owner?.name ?? '—'}</span>
          </>
        }
        actions={
          <>
            {permissions.canAssign && (
              <Link to={wsPath.groupAssign(group.id)} className={staffButtonClasses()}>
                <BookPlus className="size-4" aria-hidden="true" />
                Assign courses
              </Link>
            )}
            {permissions.canEdit && <StaffButton variant="secondary" leftIcon={Pencil} onClick={() => setEditing(true)}>Edit group</StaffButton>}
            {permissions.canArchive && <StaffButton variant="secondary" leftIcon={Archive} onClick={() => setStatusTarget('archived')}>Archive</StaffButton>}
            {permissions.canRestore && <StaffButton variant="secondary" leftIcon={ArchiveRestore} onClick={() => setStatusTarget('active')}>Restore</StaffButton>}
          </>
        }
      />
      {archived && <p className="rounded-md border border-zinc-200 bg-zinc-50 p-3 text-sm text-zinc-700">This group is archived. Its members keep the courses it gave them. Restore it to edit it or assign more courses.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Members" value={members.length} />
        <StatCard label="Group courses" value={courses.length} />
        <StatCard label="Completed (all members)" value={courses.reduce((sum, course) => sum + course.completedCount, 0)} hint={`of ${courses.reduce((sum, course) => sum + course.assignedCount, 0)} assignments`} />
      </div>
      <Panel title="Members" padded={false}>
        {members.length === 0 ? (
          <EmptyMessage title="No members yet." action={permissions.canEdit && <StaffButton variant="secondary" onClick={() => setEditing(true)}>Add members</StaffButton>}>
            Add trainees you manage, then assign courses to the group.
          </EmptyMessage>
        ) : (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[44rem]')}>
              <caption className="sr-only">Members of {group.name}</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Trainee</th>
                  <th scope="col" className={table.th}>Department</th>
                  <th scope="col" className={`${table.th} text-right`}>Group courses done</th>
                  <th scope="col" className={table.th}>Progress in group courses</th>
                  <th scope="col" className={table.th}>Account</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id} className={table.row}>
                    <td className={table.td}>
                      <Link to={wsPath.trainee(member.id)} className="font-medium text-zinc-900 hover:underline">{member.name}</Link>
                      <p className="text-xs text-zinc-500">{[member.employeeId, member.jobTitle].filter(Boolean).join(' · ')}</p>
                    </td>
                    <td className={table.td}>{member.department?.name ?? '—'}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{member.groupCompletedCount}/{member.groupCourseCount}</td>
                    <td className={table.td}>{member.groupCourseCount === 0 ? <span className="text-zinc-500">No group courses</span> : <ProgressMeter percent={member.progressPercent} label={`${member.name} progress`} />}</td>
                    <td className={table.td}><Tag tone={member.accountStatus === 'active' ? 'green' : 'neutral'}>{member.accountStatus === 'active' ? 'Active' : 'Deactivated'}</Tag></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel
        title="Group courses"
        description="Courses this group gave its members. A member who already had a course kept their own entry: a group assignment never replaces an individual path entry."
        padded={false}
      >
        {courses.length === 0 ? (
          <EmptyMessage title="No courses assigned to this group yet." action={permissions.canAssign && <Link to={wsPath.groupAssign(group.id)} className={staffButtonClasses({ variant: 'secondary' })}>Assign courses</Link>} />
        ) : (
          <div className={table.wrap}>
            <table className={cn(table.table, 'min-w-[32rem]')}>
              <caption className="sr-only">Courses of {group.name}</caption>
              <thead>
                <tr>
                  <th scope="col" className={table.th}>Course</th>
                  <th scope="col" className={`${table.th} text-right`}>Assigned through the group</th>
                  <th scope="col" className={`${table.th} text-right`}>Completed</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr key={course.id} className={table.row}>
                    <td className={`${table.td} font-medium`}>{course.title}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.assignedCount}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{course.completedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <GroupFormDialog open={editing} onClose={() => setEditing(false)} group={group} memberIds={members.map((member) => member.id)} />
      <ConfirmDialog
        open={statusTarget !== null}
        title={statusTarget === 'archived' ? 'Archive this group?' : 'Restore this group?'}
        confirmLabel={statusTarget === 'archived' ? 'Archive group' : 'Restore group'}
        busy={changeStatus.isPending}
        error={changeStatus.error?.message}
        onConfirm={() => changeStatus.mutate(statusTarget)}
        onClose={() => {
          setStatusTarget(null);
          changeStatus.reset();
        }}
      >
        <p>
          {statusTarget === 'archived'
            ? 'The group leaves the active list and cannot get new courses. Its members keep every course and their progress.'
            : 'The group becomes active again. You can edit it and assign courses to it.'}
        </p>
      </ConfirmDialog>
    </div>
  );
}
