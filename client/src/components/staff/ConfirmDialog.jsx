// The plain dialog and button.
import StaffButton from '@/components/staff/StaffButton';
import StaffDialog from '@/components/staff/StaffDialog';

/**
 * Ask before an action that is hard to undo.
 *   <ConfirmDialog open={...} title="Delete module?" confirmLabel="Delete module" danger onConfirm={...} onClose={...}>
 *     Its 3 lessons are deleted too.
 *   </ConfirmDialog>
 * busy: the confirm button shows a spinner while the request runs. error: a message from a failed try.
 */
export default function ConfirmDialog({ open, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, error, confirmDisabled = false, onConfirm, onClose }) {
  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <StaffButton variant="secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </StaffButton>
          <StaffButton variant={danger ? 'dangerSolid' : 'primary'} onClick={onConfirm} loading={busy} disabled={confirmDisabled}>
            {confirmLabel}
          </StaffButton>
        </>
      }
    >
      <div className="space-y-3 text-sm text-zinc-700">{children}</div>
      {error && <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    </StaffDialog>
  );
}
