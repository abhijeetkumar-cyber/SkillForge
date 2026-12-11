// useState keeps the stored file's details and the upload state; useId links the input to its label.
import { useId, useState } from 'react';
// useFormContext reads and sets the parent form's fields.
import { useFormContext, useWatch } from 'react-hook-form';
// The icons.
import { Eye, Upload } from 'lucide-react';
// The plain kit.
import { StaffButton } from '@/components/staff';
// The file preview.
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The video file rules (types and the largest size).
import { FILE_RULES, MATERIAL_KINDS } from '@/constants/courses';
// The size in words.
import { formatBytes } from '@/lib/formatBytes';
// The file store (it checks the type and size, and keeps the file in IndexedDB).
import { saveFile } from '@/services/fileStorageService';

// The "accept" hint of the file picker (the store checks the file again).
const VIDEO_ACCEPT = FILE_RULES[MATERIAL_KINDS.VIDEO].extensions.join(',');

/** How long a video file plays, in whole seconds, read by the browser from the file. null when it cannot tell. */
function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    // Only the header of the file is read, not the whole video.
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(video.duration) ? Math.max(1, Math.round(video.duration)) : null);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    video.src = url;
  });
}

/**
 * The video of a video lesson. Choosing a file stores it at once (the lesson keeps its id in videoFileId)
 * and fills the length from the file. initialFile: the stored file of a saved lesson, or null.
 * The old video stays in the live course until the trainer publishes; the service deletes it only then.
 */
export default function VideoUploadField({ initialFile = null }) {
  const inputId = useId();
  const { setValue, formState } = useFormContext();
  const videoFileId = useWatch({ name: 'videoFileId' });
  // The details of the file the field shows now.
  const [file, setFile] = useState(initialFile);
  // "uploading", or the error text of a failed upload.
  const [state, setState] = useState({ uploading: false, error: '' });
  // The preview dialog.
  const [previewOpen, setPreviewOpen] = useState(false);
  const fieldError = formState.errors.videoFileId?.message;

  /** Store the chosen file and put its id and length on the form. */
  async function upload(event) {
    const chosen = event.target.files?.[0];
    // Clear the picker, so the same file can be chosen again after an error.
    event.target.value = '';
    if (!chosen) return;
    setState({ uploading: true, error: '' });
    try {
      const [stored, seconds] = await Promise.all([saveFile(chosen, MATERIAL_KINDS.VIDEO), readDuration(chosen)]);
      setFile(stored);
      setValue('videoFileId', stored.id, { shouldDirty: true, shouldValidate: true });
      if (seconds) setValue('durationSeconds', String(seconds), { shouldDirty: true, shouldValidate: true });
      setState({ uploading: false, error: '' });
    } catch (error) {
      setState({ uploading: false, error: error.message ?? 'The video could not be uploaded.' });
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-medium text-zinc-800" id={`${inputId}-label`}>
        Video file<span className="ml-0.5 text-red-700" aria-hidden="true">*</span>
      </p>
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-zinc-200 bg-zinc-50 p-3">
        {file && videoFileId === file.id ? (
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium text-zinc-900">{file.name}</p>
            <p className="text-xs text-zinc-600">{formatBytes(file.size)}</p>
          </div>
        ) : (
          <p className="flex-1 text-sm text-zinc-600">{videoFileId ? 'A video is stored for this lesson.' : 'No video yet. MP4, WebM or MOV, up to 200 MB.'}</p>
        )}
        {file && videoFileId === file.id && (
          <StaffButton variant="secondary" size="sm" leftIcon={Eye} onClick={() => setPreviewOpen(true)}>
            Preview
          </StaffButton>
        )}
        {/* The real file input is hidden; the label looks like a button and opens it. */}
        <label htmlFor={inputId} className="sbtn sbtn-secondary cursor-pointer px-2.5 py-1.5 text-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-700">
          <Upload className="size-4" aria-hidden="true" />
          {state.uploading ? 'Uploading…' : videoFileId ? 'Replace video' : 'Upload video'}
          <input id={inputId} type="file" accept={VIDEO_ACCEPT} onChange={upload} disabled={state.uploading} className="sr-only" aria-labelledby={`${inputId}-label`} />
        </label>
      </div>
      {state.uploading && <p role="status" className="text-xs text-zinc-600">Uploading the video. Keep this page open.</p>}
      {(state.error || fieldError) && <p role="alert" className="text-xs font-medium text-red-700">{state.error || fieldError}</p>}
      {file && <FilePreviewDialog file={file} open={previewOpen} onClose={() => setPreviewOpen(false)} />}
    </div>
  );
}
