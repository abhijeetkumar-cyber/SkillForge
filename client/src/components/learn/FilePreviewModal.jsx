// useQuery asks the file store for the file's address.
import { useQuery } from '@tanstack/react-query';
// The download icon.
import { Download } from 'lucide-react';
// UI kit parts.
import { Alert, Button, Modal, Spinner } from '@/components/ui';
// The cache keys and the size text.
import { queryKeys, SIGNED_LINK_QUERY } from '@/lib/queryClient';
import { formatBytes } from '@/lib/formatBytes';
// The stored file's signed link, and a fresh download link on click.
import { downloadFile, getFileUrl } from '@/services/fileStorageService';
// toast shows a short message when a download fails.
import toast from 'react-hot-toast';

/**
 * Preview a course file for the trainee: a PDF in the browser's viewer, a video in a player, an image.
 * Other types cannot show here; the dialog offers the download (when the trainer allowed it).
 * file: { id, name, mimeType, size }. downloadable: false hides the download (view only).
 */
export default function FilePreviewModal({ file, open, onClose, downloadable = true }) {
  const urlQuery = useQuery({ queryKey: queryKeys.fileUrl(file?.id), queryFn: () => getFileUrl(file.id), enabled: Boolean(open && file), ...SIGNED_LINK_QUERY });
  const url = urlQuery.data?.url;
  const type = file?.mimeType ?? '';
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={file?.name ?? 'File'}
      description={file ? `${type || 'File'} · ${formatBytes(file.size)}` : undefined}
      footer={
        url && downloadable ? (
          // A fresh download link on click (an <a download> is ignored for B2, another origin).
          <Button variant="secondary" leftIcon={Download} onClick={() => downloadFile(file.id).catch((error) => toast.error(error.message))}>
            Download
          </Button>
        ) : null
      }
    >
      {urlQuery.isPending && <Spinner label="Opening the file" />}
      {urlQuery.isError && <Alert variant="error" title="The file could not be opened">{urlQuery.error.message}</Alert>}
      {url && type === 'application/pdf' && <iframe src={url} title={`Preview of ${file.name}`} className="h-[65dvh] w-full rounded-xl border border-line bg-white" />}
      {url && type.startsWith('video/') && <video src={url} controls className="max-h-[65dvh] w-full rounded-xl bg-black" />}
      {url && type.startsWith('image/') && <img src={url} alt={file.name} className="mx-auto max-h-[65dvh] rounded-xl" />}
      {url && type !== 'application/pdf' && !type.startsWith('video/') && !type.startsWith('image/') && (
        <p className="py-4 text-sm text-slate-700">A preview is not available for this file type.{downloadable ? ' Download it to open it.' : ''}</p>
      )}
    </Modal>
  );
}
