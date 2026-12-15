// useQuery loads the file's URL.
import { useQuery } from '@tanstack/react-query';
// The download icon.
import { Download } from 'lucide-react';
// The plain kit.
import { ErrorMessage, LoadingState, StaffButton, StaffDialog, staffToast } from '@/components/staff';
// The query keys.
import { queryKeys, SIGNED_LINK_QUERY } from '@/lib/queryClient';
// The size in words.
import { formatBytes } from '@/lib/formatBytes';
// The file store (it checks who may open the file).
import { downloadFile, getFileUrl } from '@/services/fileStorageService';

/**
 * Show a stored file: a PDF in the browser's viewer, a video in a player, an image as it is.
 * Other types (a presentation, a ZIP) cannot show here: the dialog offers the download.
 * file: { id, name, mimeType, size }. downloadable: false hides the download link (view only).
 */
export default function FilePreviewDialog({ file, open, onClose, downloadable = true }) {
  const urlQuery = useQuery({ queryKey: queryKeys.fileUrl(file?.id), queryFn: () => getFileUrl(file.id), enabled: Boolean(open && file), ...SIGNED_LINK_QUERY });
  const url = urlQuery.data?.url;
  const type = file?.mimeType ?? '';
  return (
    <StaffDialog
      open={open}
      onClose={onClose}
      size="xl"
      title={file?.name ?? 'File'}
      description={file ? `${type || 'File'} · ${formatBytes(file.size)}` : undefined}
      footer={
        url && downloadable ? (
          // A fresh download link on click (an <a download> is ignored for B2, another origin).
          <StaffButton variant="secondary" leftIcon={Download} onClick={() => downloadFile(file.id).catch((error) => staffToast.error(error.message))}>
            Download
          </StaffButton>
        ) : null
      }
    >
      {urlQuery.isPending && <LoadingState label="Opening the file…" />}
      {urlQuery.isError && <ErrorMessage error={urlQuery.error} onRetry={() => urlQuery.refetch()} title="The file could not be opened." />}
      {url && type === 'application/pdf' && <iframe src={url} title={file.name} className="h-[70dvh] w-full rounded-md border border-zinc-200" />}
      {url && type.startsWith('video/') && <video src={url} controls className="max-h-[70dvh] w-full rounded-md bg-black" />}
      {url && type.startsWith('image/') && <img src={url} alt={file.name} className="mx-auto max-h-[70dvh] rounded-md" />}
      {url && !type.startsWith('video/') && !type.startsWith('image/') && type !== 'application/pdf' && (
        <p className="py-6 text-sm text-zinc-700">A preview is not available for this file type.{downloadable ? ' Download it to open it.' : ''}</p>
      )}
    </StaffDialog>
  );
}
