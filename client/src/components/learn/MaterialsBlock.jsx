// useState remembers the file in the preview dialog.
import { useState } from 'react';
// toast shows a short message when a download fails.
import toast from 'react-hot-toast';
// Icons.
import { Download, ExternalLink, Eye, FileText, Link2, PlayCircle, StickyNote } from 'lucide-react';
// The preview dialog.
import FilePreviewModal from '@/components/learn/FilePreviewModal';
// UI kit parts.
import { Button, buttonClasses } from '@/components/ui';
// The material kinds and their words.
import { MATERIAL_KIND_LABELS, MATERIAL_KINDS } from '@/constants/courses';
// The size text.
import { formatBytes } from '@/lib/formatBytes';
// Saves a stored file through a fresh download link.
import { downloadFile } from '@/services/fileStorageService';

// The icon of each material kind.
const KIND_ICONS = {
  [MATERIAL_KINDS.PDF]: FileText,
  [MATERIAL_KINDS.SLIDES]: FileText,
  [MATERIAL_KINDS.FILE]: FileText,
  [MATERIAL_KINDS.VIDEO]: PlayCircle,
  [MATERIAL_KINDS.LINK]: Link2,
  [MATERIAL_KINDS.VIDEO_LINK]: PlayCircle,
  [MATERIAL_KINDS.NOTE]: StickyNote,
};

/** The Download button of a stored file: it asks the API for a fresh download link only when clicked. */
function DownloadLink({ file }) {
  // True while the link is on its way; the button then waits.
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      await downloadFile(file.id);
    } catch (error) {
      toast.error(error.message ?? 'The file could not be downloaded.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" size="sm" leftIcon={Download} onClick={download} isLoading={busy} loadingText="Downloading" aria-label={`Download ${file.name}`}>
      Download
    </Button>
  );
}

/**
 * The PDFs and other materials of a lesson: files with Preview and Download (Download only when the
 * trainer allowed it), links that open in a new tab, and short notes. Nothing shows without materials.
 * materials: [{ id, kind, title, url, text, downloadable, file: { id, name, mimeType, size } | null }].
 */
export default function MaterialsBlock({ materials }) {
  const [preview, setPreview] = useState(null);
  if (!materials || materials.length === 0) return null;
  return (
    <section aria-labelledby="materials-title" className="rounded-2xl border border-line bg-white p-5 sm:p-7">
      <p className="grove-eyebrow">Resources</p>
      <h2 id="materials-title" className="mt-1 text-xl">Materials</h2>
      <ul className="mt-3 divide-y divide-line">
        {materials.map((material) => {
          const Icon = KIND_ICONS[material.kind] ?? FileText;
          return (
            <li key={material.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
              <span className="flex min-w-0 flex-1 items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-forest-100 text-forest-700" aria-hidden="true">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium break-words text-slate-900">{material.title}</span>
                  <span className="block text-xs text-slate-600">
                    {MATERIAL_KIND_LABELS[material.kind]}
                    {material.file ? ` · ${formatBytes(material.file.size)}` : ''}
                  </span>
                  {material.kind === MATERIAL_KINDS.NOTE && material.text && <span className="mt-1 block text-sm whitespace-pre-line text-slate-700">{material.text}</span>}
                </span>
              </span>
              {/* The actions: a file previews (and downloads when allowed); a link opens in a new tab. */}
              <span className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                {material.file && (
                  <Button variant="secondary" size="sm" leftIcon={Eye} onClick={() => setPreview(material)} aria-label={`Preview ${material.title}`}>
                    Preview
                  </Button>
                )}
                {material.file && material.downloadable && <DownloadLink file={material.file} />}
                {material.url && (
                  <a href={material.url} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: 'outline', size: 'sm' })}>
                    <ExternalLink className="size-4" aria-hidden="true" /> Open<span className="sr-only"> {material.title} in a new tab</span>
                  </a>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {preview && <FilePreviewModal file={preview.file} open downloadable={preview.downloadable} onClose={() => setPreview(null)} />}
    </section>
  );
}
