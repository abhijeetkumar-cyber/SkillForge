// useState keeps the open dialogs and the open tab.
import { useState } from 'react';
// useQuery loads the invites; useMutation resends or cancels one.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The icons.
import { Copy, Mail, RefreshCw, UserPlus, Users, XCircle } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, EmptyMessage, ErrorMessage, LoadingState, PageHeader, Panel, StaffButton, StaffTabs, staffToast, table } from '@/components/staff';
// The dialogs that make invites, and the copy helper.
import BulkInviteDialog from '@/components/workspace/BulkInviteDialog';
import InviteDialog from '@/components/workspace/InviteDialog';
import { copyInviteLink } from '@/components/workspace/inviteOptions';
// The invite statuses.
import { INVITE_STATUS } from '@/constants/invites';
// The role words.
import { ROLE_LABELS } from '@/constants/roles';
// The tab in the address.
import useUrlFilters from '@/hooks/useUrlFilters';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The invite service.
import { listInvites, resendInvite, revokeInvite } from '@/services/inviteService';

// The three tabs, one per invite status.
const TABS = [
  { id: INVITE_STATUS.PENDING, label: 'Pending' },
  { id: INVITE_STATUS.ACCEPTED, label: 'Accepted' },
  { id: INVITE_STATUS.EXPIRED, label: 'Expired' },
];

/**
 * Invitations (/workspace/invitations, admin and manager): pending, accepted and expired invites in tabs.
 * A manager sees only the invites they sent (the server decides). Invite one person or many; resend
 * (a new link, a new expiry date and a new email; an admin's new link is copied at once); cancel an invite that was not used.
 * The API emails every link. It keeps only a hash of a link, so a list cannot show an old link again (C2).
 */
export default function InvitationsPage() {
  const queryClient = useQueryClient();
  // The open tab, in the address (?tab=expired), so a refresh keeps it.
  const [filters, setFilter] = useUrlFilters({ tab: INVITE_STATUS.PENDING });
  const tab = TABS.some((item) => item.id === filters.tab) ? filters.tab : INVITE_STATUS.PENDING;
  const [inviteOneOpen, setInviteOneOpen] = useState(false);
  const [inviteManyOpen, setInviteManyOpen] = useState(false);
  // The invite of the cancel question.
  const [cancelTarget, setCancelTarget] = useState(null);

  const query = useQuery({ queryKey: wsKeys.invites, queryFn: listInvites });

  // A new link and a new expiry date for one invite.
  const resend = useMutation({
    mutationFn: resendInvite,
    onSuccess: async (invite) => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      // The new link went out by email; say so when it did not.
      if (invite.emailStatus === 'failed' && !invite.invitePath) {
        staffToast.error(`The email to ${invite.name} did not go out. Try again later, or ask an admin for help.`);
        return;
      }
      // Admins get the new link too: copy it at once (the old one does not work any more). Managers get none.
      const copied = invite.invitePath ? await copyInviteLink(invite.invitePath) : false;
      staffToast.success(copied ? `New link for ${invite.name} is copied. It works until ${formatDate(invite.expiresAt)}.` : `New link made and emailed to ${invite.name}.`);
    },
    onError: (error) => staffToast.error(error.message),
  });
  // Cancel (delete) an invite that was not used.
  const cancel = useMutation({
    mutationFn: revokeInvite,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`The invite of ${cancelTarget?.name ?? 'this person'} is cancelled. Its link does not work any more.`);
      setCancelTarget(null);
    },
  });

  /** Copy a pending link and say so. */
  async function copy(invite) {
    if (await copyInviteLink(invite.invitePath)) staffToast.success(`The link for ${invite.name} is copied.`);
    else staffToast.error('The link could not be copied. Your browser did not allow it.');
  }

  /** Close the cancel question and forget a failed try. */
  function closeCancel() {
    cancel.reset();
    setCancelTarget(null);
  }

  const items = query.data?.items ?? [];
  // The number of invites of each status, for the tab labels.
  const count = (status) => items.filter((invite) => invite.status === status).length;
  const rows = items.filter((invite) => invite.status === tab);

  return (
    <div className="space-y-6">
      <title>Invitations | SkillForge</title>
      <PageHeader
        title="Invitations"
        description="People join SkillForge only through an invitation. Each link works once, for the number of days in Settings."
        actions={
          <>
            <StaffButton leftIcon={UserPlus} onClick={() => setInviteOneOpen(true)}>Invite one person</StaffButton>
            <StaffButton variant="secondary" leftIcon={Users} onClick={() => setInviteManyOpen(true)}>Invite many</StaffButton>
          </>
        }
      />
      {/* How links reach people, said plainly. */}
      <p className="flex items-start gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900">
        <Mail className="mt-0.5 size-4 flex-none" aria-hidden="true" />
        SkillForge emails each invite link, and the person sets their own password. If an email does not arrive, use Resend: the old link stops working. Admins can also copy a new link right after they make or resend an invite.
      </p>
      {query.isPending && <LoadingState label="Loading invitations…" />}
      {query.isError && <ErrorMessage error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (
        <StaffTabs label="Invitations by status" tabs={TABS.map((item) => ({ ...item, count: count(item.id) }))} value={tab} onChange={(value) => setFilter('tab', value === INVITE_STATUS.PENDING ? '' : value)}>
          <Panel padded={false}>
            {rows.length === 0 && (
              <EmptyMessage title={`No ${TABS.find((item) => item.id === tab).label.toLowerCase()} invitations.`}>
                {tab === INVITE_STATUS.PENDING ? 'Invite someone with the buttons above.' : 'Invitations move here by themselves.'}
              </EmptyMessage>
            )}
            {rows.length > 0 && (
              <div className={table.wrap}>
                <table className={cn(table.table, 'min-w-[64rem]')}>
                  <caption className="sr-only">{TABS.find((item) => item.id === tab).label} invitations</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={table.th}>Person</th>
                      <th scope="col" className={table.th}>Role</th>
                      <th scope="col" className={table.th}>Department</th>
                      <th scope="col" className={table.th}>Manager / trainer</th>
                      <th scope="col" className={table.th}>Sent</th>
                      <th scope="col" className={table.th}>{tab === INVITE_STATUS.ACCEPTED ? 'Accepted' : tab === INVITE_STATUS.EXPIRED ? 'Expired' : 'Expires'}</th>
                      <th scope="col" className={`${table.th} text-right`}>Resent</th>
                      <th scope="col" className={`${table.th} text-right`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((invite) => (
                      <tr key={invite.id} className={table.row}>
                        <td className={table.td}>
                          <span className="font-medium text-zinc-900">{invite.name}</span>
                          <p className="text-xs break-all text-zinc-500">{invite.email}</p>
                        </td>
                        <td className={table.td}>
                          {ROLE_LABELS[invite.role]}
                          <p className="text-xs text-zinc-500">{invite.jobTitle}</p>
                        </td>
                        <td className={table.td}>{invite.department?.name ?? '—'}</td>
                        <td className={table.td}>
                          {invite.manager || invite.trainer ? (
                            <>
                              {invite.manager && <p>Manager: {invite.manager.name}</p>}
                              {invite.trainer && <p className="text-xs text-zinc-500">Trainer: {invite.trainer.name}</p>}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className={`${table.td} whitespace-nowrap`}>
                          {formatDate(invite.createdAt)}
                          {invite.invitedBy && <p className="text-xs text-zinc-500">by {invite.invitedBy.name}</p>}
                        </td>
                        <td className={`${table.td} whitespace-nowrap`}>
                          {tab === INVITE_STATUS.ACCEPTED ? (invite.acceptedAt ? formatDate(invite.acceptedAt) : '—') : (
                            <>
                              {formatDate(invite.expiresAt)}
                              <p className="text-xs text-zinc-500">{formatRelative(invite.expiresAt)}</p>
                            </>
                          )}
                        </td>
                        <td className={`${table.td} text-right tabular-nums`}>
                          {invite.resendCount}
                          {invite.resentAt && <p className="text-xs text-zinc-500">last {formatRelative(invite.resentAt)}</p>}
                        </td>
                        <td className={table.td}>
                          <div className="flex justify-end gap-1.5">
                            {invite.permissions.canCopyLink && (
                              <StaffButton variant="secondary" size="sm" leftIcon={Copy} onClick={() => copy(invite)} aria-label={`Copy the invite link of ${invite.name}`}>
                                Copy link
                              </StaffButton>
                            )}
                            {invite.permissions.canResend && (
                              <StaffButton
                                variant="secondary"
                                size="sm"
                                leftIcon={RefreshCw}
                                loading={resend.isPending && resend.variables === invite.id}
                                onClick={() => resend.mutate(invite.id)}
                                aria-label={`Resend the invite of ${invite.name}`}
                              >
                                Resend
                              </StaffButton>
                            )}
                            {invite.permissions.canRevoke && (
                              <StaffButton variant="danger" size="sm" leftIcon={XCircle} onClick={() => setCancelTarget(invite)} aria-label={`Cancel the invite of ${invite.name}`}>
                                Cancel
                              </StaffButton>
                            )}
                            {/* An accepted invite made an account: nothing to do here. */}
                            {tab === INVITE_STATUS.ACCEPTED && <span className="text-xs text-zinc-500">Account made</span>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </StaffTabs>
      )}

      <InviteDialog open={inviteOneOpen} onClose={() => setInviteOneOpen(false)} />
      <BulkInviteDialog open={inviteManyOpen} onClose={() => setInviteManyOpen(false)} />
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel the invite of ${cancelTarget?.name}?`}
        confirmLabel="Cancel invite"
        cancelLabel="Keep it"
        danger
        busy={cancel.isPending}
        error={cancel.error?.message}
        onConfirm={() => cancel.mutate(cancelTarget.id)}
        onClose={closeCancel}
      >
        <p>The link stops working at once. You can invite {cancelTarget?.email} again later.</p>
      </ConfirmDialog>
    </div>
  );
}
