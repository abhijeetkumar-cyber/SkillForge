// useEffect fills the form when the settings arrive.
import { useEffect } from 'react';
// useQuery loads the settings; useMutation saves them.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// The form state and the schema bridge.
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
// The plain kit.
import { ErrorMessage, FormError, LoadingState, PageHeader, Panel, StaffButton, TextField, staffToast } from '@/components/staff';
// Dates in words.
import { formatDate } from '@/lib/dates';
// The query keys of the workspace.
import { wsKeys } from '@/lib/workspaceKeys';
// The schema the service checks too.
import { settingsSchema } from '@/schemas/settingsSchemas';
// The settings service.
import { getSettings, updateSettings } from '@/services/settingsService';

/**
 * Settings (/workspace/settings, admin): the platform values the services read on each request.
 * Invite link days: how long a new or resent invite link works.
 * Falling-behind days: how many days without activity mark a trainee "Falling behind".
 */
export default function SettingsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: wsKeys.settings, queryFn: getSettings });
  const { register, handleSubmit, reset, setError, formState } = useForm({ resolver: zodResolver(settingsSchema), mode: 'onTouched', defaultValues: { inviteValidDays: '', fallingBehindIdleDays: '' } });
  const { errors, isDirty } = formState;

  // Fill the form with the saved values (and again after a save).
  useEffect(() => {
    if (query.data) reset({ inviteValidDays: query.data.inviteValidDays, fallingBehindIdleDays: query.data.fallingBehindIdleDays });
  }, [query.data, reset]);

  const save = useMutation({
    mutationFn: updateSettings,
    onSuccess: () => {
      // The falling-behind number changes every trainee list and report.
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success('The settings are saved.');
    },
    onError: (error) => {
      if (error.field) setError(error.field, { type: 'server', message: error.message });
      else setError('root.server', { type: 'server', message: error.message });
    },
  });

  return (
    <div className="space-y-6">
      <title>Settings | SkillForge</title>
      <PageHeader title="Settings" description="Platform values for every user. A change applies at once." />
      {query.isPending && <LoadingState label="Loading the settings…" />}
      {query.isError && <ErrorMessage error={query.error} onRetry={() => query.refetch()} />}
      {query.data && (
        <Panel title="Invitations and progress" className="max-w-2xl">
          <form noValidate onSubmit={handleSubmit((values) => save.mutate(values))} className="space-y-5">
            <FormError message={errors.root?.server?.message} />
            <TextField
              label="Invite link days"
              type="number"
              inputMode="numeric"
              min={1}
              max={30}
              required
              hint="How many days a new or resent invite link works (1 to 30). Links that exist keep their date; Resend gives a new date."
              error={errors.inviteValidDays?.message}
              {...register('inviteValidDays')}
            />
            <TextField
              label="Falling-behind days"
              type="number"
              inputMode="numeric"
              min={3}
              max={60}
              required
              hint="A trainee with an open course and no activity for this many days shows as “Falling behind” in trainee lists, dashboards and reports (3 to 60)."
              error={errors.fallingBehindIdleDays?.message}
              {...register('fallingBehindIdleDays')}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
              <p className="text-xs text-zinc-500">
                {query.data.updatedAt ? `Last changed by ${query.data.updatedBy?.name ?? 'an admin'} on ${formatDate(query.data.updatedAt)}.` : 'These are the default values.'}
              </p>
              <StaffButton type="submit" loading={save.isPending} disabled={!isDirty}>Save settings</StaffButton>
            </div>
          </form>
        </Panel>
      )}
    </div>
  );
}
