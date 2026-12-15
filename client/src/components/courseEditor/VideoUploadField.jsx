// useState keeps the stored file's details and the upload state.
import { useState } from 'react';
// useFormContext reads and sets the parent form's fields.
import { useFormContext, useWatch } from 'react-hook-form';
// The icons.
import { Eye } from 'lucide-react';
// The plain kit.
import { StaffButton, StaffFilePicker } from '@/components/staff';
// The file preview.
import FilePreviewDialog from '@/components/trainer/FilePreviewDialog';
// The video file rules (types and the largest size).
import { FILE_RULES, MATERIAL_KINDS } from '@/constants/courses';
// The file store (it checks the type and size, then uploads the file through a signed link).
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
  async function upload(chosen, event) {
    // Clear the picker, so the same file can be chosen again after an error.
    event.target.value = '';
    if (!chosen) return;
    setState({ uploading: true, error: '', name: chosen.name, size: chosen.size });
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

  // The file to show: the one stored by this field, or a note that the lesson already has a video.
  const shown = file && videoFileId === file.id ? file : videoFileId ? { name: 'A video is stored for this lesson.' } : null;

  return (
    <>
      {/* The video file: a drop area with "Choose a file" (the shared picker in the staff look). */}
      {/* A chosen file uploads at once; the row then shows it as uploaded, with Preview and Replace. */}
      <StaffFilePicker
        label="Video file"
        required
        accept={VIDEO_ACCEPT}
        hint="MP4, WebM or MOV, up to 200 MB. Keep this page open while it uploads."
        error={state.error || fieldError || undefined}
        file={state.uploading ? { name: state.name, size: state.size } : shown}
        status={state.uploading ? 'uploading' : 'stored'}
        chooseLabel="Upload video"
        replaceLabel="Replace video"
        onSelect={upload}
      >
        {!state.uploading && file && videoFileId === file.id && (
          <StaffButton variant="secondary" size="sm" leftIcon={Eye} onClick={() => setPreviewOpen(true)}>
            Preview
          </StaffButton>
        )}
      </StaffFilePicker>
      {file && <FilePreviewDialog file={file} open={previewOpen} onClose={() => setPreviewOpen(false)} />}
    </>
  );
}
