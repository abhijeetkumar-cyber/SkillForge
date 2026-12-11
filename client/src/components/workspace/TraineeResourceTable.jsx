// useState keeps the open dialog.
import { useState } from 'react';
// Link opens a trainee profile.
import { Link } from 'react-router';
// useMutation removes a resource.
import { useMutation, useQueryClient } from '@tanstack/react-query';
// The icons.
import { ExternalLink, Eye, Pencil, Trash2 } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, StaffButton, Tag, staffButtonClasses, staffToast, table } from '@/components/staff';
// The file viewer (PDF in the browser; download when allowed).
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The add and edit dialog.
import TraineeResourceDialog from '@/components/workspace/TraineeResourceDialog';
// The workspace addresses.
import { wsPath } from '@/constants/workspace';
// cn joins class names.
import { cn } from '@/lib/cn';
// Dates in words.
import { formatDate, formatRelative } from '@/lib/dates';
// The workspace query keys.
import { wsKeys } from '@/lib/workspaceKeys';
// The remove call.
import { removeTraineeResource } from '@/services/traineeResourceService';

/**
 * The table of trainee resources with the row actions View (PDF) or Open (link), Edit and Remove.
 * showTrainee: a Trainee column (the Resources page lists the resources of many trainees).
 */
export default function TraineeResourceTable({ items, showTrainee = false }) {
  const queryClient = useQueryClient();
  // The open dialog: { type: 'view' | 'edit' | 'remove', resource } or null.
  const [dialog, setDialog] = useState(null);
  const remove = useMutation({
    mutationFn: (resource) => removeTraineeResource(resource.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: wsKeys.all });
      staffToast.success(`${dialog.resource.title} is removed.`);
      setDialog(null);
    },
  });

  return (
    <>
      <div className={table.wrap}>
        <table className={cn(table.table, showTrainee ? 'min-w-[60rem]' : 'min-w-[50rem]')}>
          <caption className="sr-only">Trainee resources</caption>
          <thead>
            <tr>
              <th scope="col" className={table.th}>Resource</th>
              {showTrainee && <th scope="col" className={table.th}>Trainee</th>}
              <th scope="col" className={table.th}>Kind</th>
              <th scope="col" className={table.th}>Category</th>
              <th scope="col" className={table.th}>Added</th>
              <th scope="col" className={table.th}>Opened</th>
              <th scope="col" className={`${table.th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.map((resource) => (
              <tr key={resource.id} className={table.row}>
                <td className={table.td}>
                  <p className="font-medium text-zinc-900">{resource.title}</p>
                  {resource.instructions && <p className="line-clamp-2 text-xs text-zinc-500">{resource.instructions}</p>}
                </td>
                {showTrainee && (
                  <td className={table.td}>
                    {resource.trainee ? <Link to={wsPath.trainee(resource.trainee.id, 'resources')} className="hover:underline">{resource.trainee.name}</Link> : '—'}
                  </td>
                )}
                <td className={table.td}>
                  {resource.kindLabel}
                  {resource.kind === 'pdf' && !resource.downloadable && <p className="text-xs text-zinc-500">View only</p>}
                </td>
                <td className={table.td}>{resource.categoryLabel}</td>
                <td className={table.td}>
                  {formatDate(resource.addedAt)}
                  <p className="text-xs text-zinc-500">{resource.addedBy ? `By ${resource.addedBy.name}` : ''}</p>
                </td>
                <td className={table.td}>{resource.openedAt ? formatRelative(resource.openedAt) : <Tag>Not opened</Tag>}</td>
                <td className={`${table.td} text-right`}>
                  <div className="flex justify-end gap-1">
                    {resource.kind === 'pdf' && resource.file && (
                      <StaffButton variant="ghost" size="sm" leftIcon={Eye} onClick={() => setDialog({ type: 'view', resource })}>View</StaffButton>
                    )}
                    {resource.kind !== 'pdf' && resource.url && (
                      <a href={resource.url} target="_blank" rel="noreferrer noopener" className={staffButtonClasses({ variant: 'ghost', size: 'sm' })}>
                        <ExternalLink className="size-4" aria-hidden="true" />
                        Open<span className="sr-only"> {resource.title} in a new tab</span>
                      </a>
                    )}
                    {resource.permissions.canEdit && <StaffButton variant="ghost" size="sm" leftIcon={Pencil} onClick={() => setDialog({ type: 'edit', resource })}>Edit</StaffButton>}
                    {resource.permissions.canRemove && <StaffButton variant="ghost" size="sm" leftIcon={Trash2} onClick={() => setDialog({ type: 'remove', resource })}>Remove</StaffButton>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {dialog?.type === 'view' && <FilePreviewDialog open file={dialog.resource.file} downloadable onClose={() => setDialog(null)} />}
      {dialog?.type === 'edit' && <TraineeResourceDialog key={dialog.resource.id} open resource={dialog.resource} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog?.type === 'remove'}
        title={`Remove “${dialog?.resource.title ?? ''}”?`}
        confirmLabel="Remove resource"
        danger
        busy={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate(dialog.resource)}
        onClose={() => {
          remove.reset();
          setDialog(null);
        }}
      >
        The trainee no longer sees it. A stored PDF is deleted.
      </ConfirmDialog>
    </>
  );
}
