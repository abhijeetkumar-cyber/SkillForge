// useState keeps which dialog is open.
import { useState } from 'react';
// The icons.
import { ArrowDown, ArrowUp, Download, ExternalLink, Eye, FileText, Link2, Pencil, Plus, StickyNote, Trash2, Video } from 'lucide-react';
// The plain kit.
import { ConfirmDialog, EmptyMessage, StaffButton, StaffDialog, Tag, staffToast } from '@/components/staff';
// The file preview.
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The add and edit form.
import MaterialForm from '@/components/courseEditor/MaterialForm';
// Run a builder change and update the cache.
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The material kinds and their words.
import { FILE_MATERIAL_KINDS, MATERIAL_KIND_LABELS, MATERIAL_KINDS } from '@/constants/courses';
// Dates and sizes in words.
import { formatDate } from '@/lib/dates';
import { formatBytes } from '@/lib/formatBytes';
// The builder service and the file store.
import { addMaterial, moveMaterial, removeMaterial, updateMaterial } from '@/services/courseBuilderService';
import { getFileUrl } from '@/services/fileStorageService';

// The icon of each kind.
const KIND_ICONS = {
  [MATERIAL_KINDS.PDF]: FileText,
  [MATERIAL_KINDS.VIDEO]: Video,
  [MATERIAL_KINDS.SLIDES]: FileText,
  [MATERIAL_KINDS.FILE]: FileText,
  [MATERIAL_KINDS.LINK]: Link2,
  [MATERIAL_KINDS.VIDEO_LINK]: Video,
  [MATERIAL_KINDS.NOTE]: StickyNote,
};

/** Download a stored file: ask the store for its URL (it checks access), then let the browser save it. */
async function downloadFile(file) {
  try {
    const { url } = await getFileUrl(file.id);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
  } catch (error) {
    staffToast.error(error.message ?? 'The file could not be downloaded.');
  }
}

/** One material row: what it is, its file details and the actions. */
function MaterialRow({ material, index, count, canEdit, busy, onPreview, onEdit, onMove, onRemove }) {
  const Icon = KIND_ICONS[material.kind] ?? FileText;
  const isFile = FILE_MATERIAL_KINDS.includes(material.kind);
  const isLink = material.kind === MATERIAL_KINDS.LINK || material.kind === MATERIAL_KINDS.VIDEO_LINK;
  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start">
      <Icon className="mt-0.5 size-5 shrink-0 text-zinc-500" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium break-words text-zinc-900">{material.title}</p>
          <Tag>{MATERIAL_KIND_LABELS[material.kind]}</Tag>
          {isFile && !material.downloadable && <Tag tone="amber">View only</Tag>}
          {isFile && !material.file && <Tag tone="red">File missing</Tag>}
        </div>
        {material.description && <p className="mt-0.5 text-sm text-zinc-600">{material.description}</p>}
        <p className="mt-1 text-xs break-all text-zinc-500">
          {isFile && material.file && `${material.file.name} · ${formatBytes(material.file.size)} · uploaded ${formatDate(material.file.uploadedAt)}`}
          {isLink && material.url}
          {material.kind === MATERIAL_KINDS.NOTE && `${material.text.length} characters`}
          {!isFile && material.addedAt && ` · added ${formatDate(material.addedAt)}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {isFile && material.file && (
          <>
            <StaffButton variant="ghost" size="sm" leftIcon={Eye} onClick={() => onPreview(material)}>Preview</StaffButton>
            <StaffButton variant="ghost" size="sm" leftIcon={Download} onClick={() => downloadFile(material.file)}>Download</StaffButton>
          </>
        )}
        {isLink && (
          <a href={material.url} target="_blank" rel="noreferrer noopener" className="sbtn sbtn-ghost px-2.5 py-1.5 text-xs">
            <ExternalLink className="size-4" aria-hidden="true" />
            Open<span className="sr-only"> {material.title} (new tab)</span>
          </a>
        )}
        {material.kind === MATERIAL_KINDS.NOTE && <StaffButton variant="ghost" size="sm" leftIcon={Eye} onClick={() => onPreview(material)}>Read</StaffButton>}
        {canEdit && (
          <>
            <StaffButton variant="ghost" size="sm" leftIcon={Pencil} onClick={() => onEdit(material)}>
              {isFile ? 'Edit or replace' : 'Edit'}
            </StaffButton>
            <StaffButton variant="ghost" size="icon" aria-label={`Move ${material.title} up`} disabled={busy || index === 0} onClick={() => onMove(material, 'up')}>
              <ArrowUp className="size-4" aria-hidden="true" />
            </StaffButton>
            <StaffButton variant="ghost" size="icon" aria-label={`Move ${material.title} down`} disabled={busy || index === count - 1} onClick={() => onMove(material, 'down')}>
              <ArrowDown className="size-4" aria-hidden="true" />
            </StaffButton>
            <StaffButton variant="ghost" size="icon" aria-label={`Delete ${material.title}`} onClick={() => onRemove(material)}>
              <Trash2 className="size-4 text-red-700" aria-hidden="true" />
            </StaffButton>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * The learning materials of one lesson or assessment: PDFs, videos, presentations, files, links, video links and notes.
 * Every change goes to the draft. A replaced or deleted file stays stored while the live course uses it.
 */
export default function MaterialsEditor({ courseId, activity, canEdit = true }) {
  const materials = activity.materials;
  // The open dialog: { mode: 'add' } | { mode: 'edit', material } | { mode: 'remove', material } | null.
  const [dialog, setDialog] = useState(null);
  // The material shown in the preview.
  const [preview, setPreview] = useState(null);
  const close = () => setDialog(null);

  const add = useBuilderMutation(courseId, (values) => addMaterial(courseId, activity.id, values), { success: 'Material added to the draft.', onSuccess: close, toastErrors: false });
  const edit = useBuilderMutation(courseId, ({ materialId, values }) => updateMaterial(courseId, activity.id, materialId, values), {
    success: (_, { values }) => (values.file ? 'File replaced in the draft.' : 'Material saved to the draft.'),
    onSuccess: close,
    toastErrors: false,
  });
  const move = useBuilderMutation(courseId, ({ materialId, direction }) => moveMaterial(courseId, activity.id, materialId, direction));
  const remove = useBuilderMutation(courseId, (materialId) => removeMaterial(courseId, activity.id, materialId), { success: 'Material removed from the draft.', onSuccess: close });

  return (
    <section aria-labelledby={`materials-${activity.id}`} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id={`materials-${activity.id}`} className="text-base font-semibold">Learning materials ({materials.length})</h3>
          <p className="text-sm text-zinc-600">PDFs, videos, presentations, files, links and notes for this item.</p>
        </div>
        {canEdit && (
          <StaffButton variant="secondary" leftIcon={Plus} onClick={() => setDialog({ mode: 'add' })} disabled={materials.length >= 20}>
            Add material
          </StaffButton>
        )}
      </div>
      <div className="rounded-md border border-zinc-200">
        {materials.length === 0 ? (
          <EmptyMessage title="No materials yet.">Add a PDF, a video, slides, a link or a note.</EmptyMessage>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {materials.map((material, index) => (
              <MaterialRow
                key={material.id}
                material={material}
                index={index}
                count={materials.length}
                canEdit={canEdit}
                busy={move.isPending}
                onPreview={setPreview}
                onEdit={(target) => setDialog({ mode: 'edit', material: target })}
                onMove={(target, direction) => move.mutate({ materialId: target.id, direction })}
                onRemove={(target) => setDialog({ mode: 'remove', material: target })}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Add and edit share one dialog; the key gives each a fresh form. */}
      <StaffDialog open={dialog?.mode === 'add' || dialog?.mode === 'edit'} onClose={close} size="lg" title={dialog?.mode === 'edit' ? `Edit “${dialog.material.title}”` : 'Add material'}>
        {(dialog?.mode === 'add' || dialog?.mode === 'edit') && (
          <MaterialForm
            key={dialog.material?.id ?? 'new'}
            material={dialog.material ?? null}
            onCancel={close}
            onSubmit={(values) => (dialog.mode === 'add' ? add.mutateAsync(values) : edit.mutateAsync({ materialId: dialog.material.id, values }))}
          />
        )}
      </StaffDialog>

      <ConfirmDialog
        open={dialog?.mode === 'remove'}
        title="Delete this material?"
        confirmLabel="Delete material"
        danger
        busy={remove.isPending}
        onClose={close}
        onConfirm={() => remove.mutate(dialog.material.id)}
      >
        <p>“{dialog?.material?.title}” is removed from the draft.</p>
        <p>Trainees keep it until you publish. Its file is deleted only when no version of the course uses it.</p>
      </ConfirmDialog>

      {/* A file opens in the file preview; a note opens in a plain dialog. */}
      {preview?.file && <FilePreviewDialog file={preview.file} open onClose={() => setPreview(null)} />}
      <StaffDialog open={preview?.kind === MATERIAL_KINDS.NOTE} onClose={() => setPreview(null)} title={preview?.title ?? 'Note'}>
        <p className="text-sm whitespace-pre-line text-zinc-800">{preview?.text}</p>
      </StaffDialog>
    </section>
  );
}
