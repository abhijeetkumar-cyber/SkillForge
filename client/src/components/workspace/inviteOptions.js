// useQuery loads the options of the invite forms.
import { useQuery } from '@tanstack/react-query';
// The role values and their words.
import { ROLE_LABELS, ROLES } from '@/constants/roles';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The services of the options.
import { listDepartmentDetails } from '@/services/organisationService';
import { listManagers, listTrainers } from '@/services/userService';

// The roles an admin invites (the spec: Trainee, Trainer, Manager). Admin accounts come from an admin edit.
export const INVITE_ROLE_OPTIONS = [ROLES.EMPLOYEE, ROLES.TRAINER, ROLES.MANAGER].map((role) => ({ value: role, label: ROLE_LABELS[role] }));

/**
 * The options of the invite forms: departments, managers and trainers as { value, label } lists,
 * plus the loading and error state of the three requests. enabled: load only while the dialog is open.
 */
export function useInviteOptions(enabled) {
  const departments = useQuery({ queryKey: wsKeys.departments, queryFn: listDepartmentDetails, enabled });
  const managers = useQuery({ queryKey: wsKeys.managers, queryFn: listManagers, enabled });
  const trainers = useQuery({ queryKey: wsKeys.trainers, queryFn: listTrainers, enabled });
  const toOptions = (query) => (query.data?.items ?? []).map((item) => ({ value: item.id, label: item.name }));
  return {
    departments: toOptions(departments),
    managers: toOptions(managers),
    trainers: toOptions(trainers),
    loading: departments.isPending || managers.isPending || trainers.isPending,
    error: departments.error || managers.error || trainers.error,
    // Try the failed requests again.
    retry: () => [departments, managers, trainers].forEach((query) => query.refetch()),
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
