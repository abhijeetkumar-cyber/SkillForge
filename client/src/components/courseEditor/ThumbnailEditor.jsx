// useState keeps the upload error and the image being saved.
import { useState } from 'react';
// useQuery loads the image URL.
import { useQuery } from '@tanstack/react-query';
// The icons.
import { ImageOff } from 'lucide-react';
// The plain kit.
import { StaffFilePicker } from '@/components/staff';
// The shared mutation hook.
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The thumbnail rules.
import { FILE_RULES } from '@/constants/courses';
// The query keys and the size in words.
import { queryKeys, SIGNED_LINK_QUERY } from '@/lib/queryClient';
import { formatBytes } from '@/lib/formatBytes';
// The builder service and the file store.
import { setCourseThumbnail } from '@/services/courseBuilderService';
import { getFileUrl } from '@/services/fileStorageService';

// The rules of a thumbnail image.
const RULES = FILE_RULES.thumbnail;

/** The course image: shown, replaced or removed. The change goes to the draft. */
export default function ThumbnailEditor({ courseId, thumbnail, canEdit = true }) {
  const [error, setError] = useState('');
  // The name and size of the image being saved now, shown while it uploads.
  const [pending, setPending] = useState(null);
  const urlQuery = useQuery({ queryKey: queryKeys.fileUrl(thumbnail?.id), queryFn: () => getFileUrl(thumbnail.id), enabled: Boolean(thumbnail), ...SIGNED_LINK_QUERY });
  const change = useBuilderMutation(courseId, (file) => setCourseThumbnail(courseId, file), {
    success: (_, file) => (file ? 'Image saved to the draft.' : 'Image removed from the draft.'),
    toastErrors: false,
    onError: (failure) => setError(failure.message),
  });

  /** Store the chosen image. */
  function choose(file, event) {
    // Clear the picker, so the same image can be chosen again after an error.
    event.target.value = '';
    if (!file) return;
    setError('');
    setPending({ name: file.name, size: file.size });
    change.mutate(file);
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex aspect-video w-full max-w-60 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-zinc-100">
        {thumbnail && urlQuery.data?.url ? (
          <img src={urlQuery.data.url} alt="Course image" className="size-full object-cover" />
        ) : (
          <ImageOff className="size-6 text-zinc-400" aria-label="No course image" />
        )}
      </div>
      {canEdit ? (
        // The image file: a drop area with "Choose a file" (the shared picker in the staff look).
        // A chosen image is saved to the draft at once; Remove takes it off the draft.
        <StaffFilePicker
          className="min-w-0 flex-1"
          label="Course image"
          accept={RULES.extensions.join(',')}
          hint="PNG, JPG or WebP, up to 2 MB."
          error={error || undefined}
          file={change.isPending && pending ? pending : thumbnail}
          status={change.isPending ? 'uploading' : 'stored'}
          uploadingText={pending ? 'Uploading…' : 'Removing…'}
          chooseLabel="Upload image"
          replaceLabel="Replace image"
          onSelect={choose}
          onRemove={
            thumbnail
              ? () => {
                  setPending(null);
                  change.mutate(null);
                }
              : undefined
          }
        />
      ) : (
        <div className="space-y-2 text-sm">
          <p className="font-medium text-zinc-800">Course image</p>
          <p className="text-zinc-600">{thumbnail ? `${thumbnail.name} · ${formatBytes(thumbnail.size)}` : 'No image. PNG, JPG or WebP, up to 2 MB.'}</p>
        </div>
      )}
    </div>
  );
}
