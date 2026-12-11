// useId links the file input to its label; useState keeps the upload error.
import { useId, useState } from 'react';
// useQuery loads the image URL.
import { useQuery } from '@tanstack/react-query';
// The icons.
import { ImageOff, Trash2, Upload } from 'lucide-react';
// The plain kit.
import { StaffButton } from '@/components/staff';
// The shared mutation hook.
import useBuilderMutation from '@/components/courseEditor/useBuilderMutation';
// The thumbnail rules.
import { FILE_RULES } from '@/constants/courses';
// The query keys and the size in words.
import { queryKeys } from '@/lib/queryClient';
import { formatBytes } from '@/lib/formatBytes';
// The builder service and the file store.
import { setCourseThumbnail } from '@/services/courseBuilderService';
import { getFileUrl } from '@/services/fileStorageService';

// The rules of a thumbnail image.
const RULES = FILE_RULES.thumbnail;

/** The course image: shown, replaced or removed. The change goes to the draft. */
export default function ThumbnailEditor({ courseId, thumbnail, canEdit = true }) {
  const inputId = useId();
  const [error, setError] = useState('');
  const urlQuery = useQuery({ queryKey: queryKeys.fileUrl(thumbnail?.id), queryFn: () => getFileUrl(thumbnail.id), enabled: Boolean(thumbnail), staleTime: Infinity });
  const change = useBuilderMutation(courseId, (file) => setCourseThumbnail(courseId, file), {
    success: (_, file) => (file ? 'Image saved to the draft.' : 'Image removed from the draft.'),
    toastErrors: false,
    onError: (failure) => setError(failure.message),
  });

  /** Store the chosen image. */
  function choose(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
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
      <div className="space-y-2 text-sm">
        <p className="font-medium text-zinc-800">Course image</p>
        <p className="text-zinc-600">{thumbnail ? `${thumbnail.name} · ${formatBytes(thumbnail.size)}` : 'No image. PNG, JPG or WebP, up to 2 MB.'}</p>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <label htmlFor={inputId} className="sbtn sbtn-secondary cursor-pointer px-2.5 py-1.5 text-xs has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-emerald-700">
              <Upload className="size-4" aria-hidden="true" />
              {change.isPending ? 'Saving…' : thumbnail ? 'Replace image' : 'Upload image'}
              <input id={inputId} type="file" accept={RULES.extensions.join(',')} onChange={choose} disabled={change.isPending} className="sr-only" />
            </label>
            {thumbnail && (
              <StaffButton variant="ghost" size="sm" leftIcon={Trash2} disabled={change.isPending} onClick={() => change.mutate(null)}>Remove</StaffButton>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-xs font-medium text-red-700">{error}</p>}
      </div>
    </div>
  );
}
