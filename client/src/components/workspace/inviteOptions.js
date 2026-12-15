// useQuery loads the options of the invite forms.
import { useQuery } from '@tanstack/react-query';
// The role values and their words.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The one request that gives every option of the invite forms.
import { getInviteOptions } from '@/services/inviteService';

// The roles an admin invites (the spec: Trainee, Trainer, Manager). Admin accounts come from an admin edit.
export const INVITE_ROLE_OPTIONS = [ROLES.EMPLOYEE, ROLES.TRAINER, ROLES.MANAGER].map((role) => ({ value: role, label: ROLE_LABELS[role] }));

// The roles a manager invites into their own team (decision D14): Trainee and Trainer only.
const MANAGER_ROLE_OPTIONS = INVITE_ROLE_OPTIONS.filter((option) => option.value !== ROLES.MANAGER);

/** The role options of the invite forms for the person who invites. */
export function inviteRoleOptionsFor(viewerRole) {
  return viewerRole === ROLES.MANAGER ? MANAGER_ROLE_OPTIONS : INVITE_ROLE_OPTIONS;
}

/**
 * The options of the invite forms: departments, managers and trainers as { value, label } lists,
 * plus the loading and error state. One request: GET /api/invites/options (admins and managers;
 * a manager gets only themselves in the managers list). enabled: load only while the dialog is open.
 */
export function useInviteOptions(enabled) {
  const query = useQuery({ queryKey: wsKeys.inviteOptions, queryFn: getInviteOptions, enabled });
  const toOptions = (list) => (list ?? []).map((item) => ({ value: item.id, label: item.name }));
  return {
    departments: toOptions(query.data?.departments),
    managers: toOptions(query.data?.managers),
    trainers: toOptions(query.data?.trainers),
    loading: query.isPending,
    error: query.error,
    retry: () => query.refetch(),
  };
}

/** Copy an invite link (the site address + the invite path) to the clipboard. Returns true when it worked. */
export async function copyInviteLink(invitePath) {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${invitePath}`);
    return true;
  } catch {
    // The browser refused (no permission, or not a secure page).
    return false;
  }
}
