// useState keeps the item that is open in the preview dialog.
import { useState } from 'react';
// useQuery loads the list; useMutation records that the trainee opened an item.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
// Icons: a book mark (the section), a page (PDF), a play sign (video), a chain (link), an eye (preview), an arrow out of a box (new tab).
import { BookMarked, ExternalLink, Eye, FileText, Link2, PlayCircle } from 'lucide-react';
// The dialog that previews a stored file and offers the download when it is allowed.
import FilePreviewModal from '@/components/learn/FilePreviewModal';
// UI kit parts.
import { Alert, Badge, Button, EmptyState, Spinner, buttonClasses } from '@/components/ui';
// cn() joins class names.
import { cn } from '@/lib/cn';
// The cache key of the trainee's own resources.
import { queryKeys } from '@/lib/queryClient';
// The mock API: the list of resources for one trainee, and the "opened" record.
import { listTraineeResources, markTraineeResourceOpened } from '@/services/traineeResourceService';

// The icon of each kind of resource.
const KIND_ICONS = { pdf: FileText, video: PlayCircle, link: Link2 };

/** A short date, for example "9 Dec 2026". */
function shortDate(iso) {
  // toLocaleDateString writes the date in the reader's language.
  return iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/**
 * "From your trainer and manager": the personal resources that staff added for one trainee
 * (PDFs, videos and links), newest first. A PDF opens in a preview (download only when allowed);
 * a video or a link opens in a new tab. Each open is recorded, so staff see that it was read.
 * userId: the trainee. limit: show only the first N items (the dashboard), or all (the Resources page).
 */
export default function PersonalResources({ userId, limit = null, compact = false, className }) {
  // The cache, to refresh the list after an item is opened (the "new" tag goes away).
  const queryClient = useQueryClient();
  // The trainee's resources (mock of GET /api/users/:userId/resources).
  const query = useQuery({ queryKey: queryKeys.myResources(userId), queryFn: () => listTraineeResources(userId) });
  // Record the open (mock of POST /api/trainee-resources/:id/opened); then refresh the list.
  const opened = useMutation({
    mutationFn: markTraineeResourceOpened,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.myResources(userId) }),
  });
  // The PDF that shows in the preview dialog, or null.
  const [preview, setPreview] = useState(null);
  // Every item, or the first "limit" items.
  const all = query.data?.items ?? [];
  const items = limit ? all.slice(0, limit) : all;

  /** Open a PDF in the preview dialog and record the open. */
  function openPdf(item) {
    setPreview(item);
    opened.mutate(item.id);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {/* State 1: loading. */}
      {query.isPending && <Spinner size="sm" label="Loading your personal resources" />}
      {/* State 2: the request failed. */}
      {query.isError && (
        <Alert variant="error" title="Your personal resources could not be loaded">
          {query.error.message}
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => query.refetch()}>Try again</Button>
        </Alert>
      )}
      {/* State 3a: nothing yet. */}
      {query.isSuccess && all.length === 0 && (
        <EmptyState
          icon={BookMarked}
          title="No personal resources yet"
          description="When your trainer or manager adds a document, a video or a link for you, it shows here."
        />
      )}
      {/* State 3b: the list, newest first. */}
      {items.length > 0 && (
        <ul className={cn('grid grid-cols-1 gap-3', !compact && 'md:grid-cols-2')}>
          {items.map((item) => {
            // The icon of this kind (a page for unknown kinds).
            const Icon = KIND_ICONS[item.kind] ?? FileText;
            return (
              <li key={item.id} className={cn('flex flex-col gap-2 rounded-2xl border border-line bg-white', compact ? 'p-3' : 'p-4')}>
                {/* Top row: the kind icon, the title and the "new" tag. min-w-0 lets long titles wrap. */}
                <div className="flex items-start gap-3">
                  <span className="grid size-9 flex-none place-items-center rounded-xl bg-forest-100 text-forest-700" aria-hidden="true">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold break-words text-ink">{item.title}</p>
                    {/* Kind, category, who added it and when. */}
                    <p className="text-xs text-slate-600">
                      {item.kindLabel} · {item.categoryLabel} · from {item.addedBy?.name ?? 'your team'}
                      {item.addedAt ? ` · ${shortDate(item.addedAt)}` : ''}
                    </p>
                  </div>
                  {/* "New" until the trainee opens it once. */}
                  {!item.openedAt && <Badge variant="warning">New</Badge>}
                </div>
                {/* The description and the staff's instructions (the full page only shows both). */}
                {!compact && item.description && <p className="text-sm break-words text-slate-700">{item.description}</p>}
                {item.instructions && (
                  <p className="rounded-xl border-l-2 border-gold-500 bg-ivory-50 px-3 py-2 text-sm break-words text-slate-800">
                    <span className="font-semibold">Instructions: </span>{item.instructions}
                  </p>
                )}
                {/* The actions. A PDF previews in the page; a video or a link opens in a new tab. */}
                <div className="flex flex-wrap items-center gap-2">
                  {item.kind === 'pdf' && item.file ? (
                    <Button variant="secondary" size="sm" leftIcon={Eye} onClick={() => openPdf(item)}>
                      Preview<span className="sr-only"> {item.title}</span>
                    </Button>
                  ) : item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      onClick={() => opened.mutate(item.id)}
                      className={buttonClasses({ variant: 'secondary', size: 'sm' })}
                    >
                      <ExternalLink className="size-4" aria-hidden="true" />
                      {item.kind === 'video' ? 'Watch video' : 'Open link'}
                      <span className="sr-only"> {item.title} (opens in a new tab)</span>
                    </a>
                  ) : (
                    // A PDF whose file is missing (for example, removed from this browser's storage).
                    <span className="text-sm text-slate-600">The file is not available.</span>
                  )}
                  {/* PDF: say when the trainer allowed only viewing. */}
                  {item.kind === 'pdf' && item.file && !item.downloadable && <span className="text-xs text-slate-600">View only</span>}
                  {/* The date of the first open. */}
                  {item.openedAt && <span className="text-xs text-slate-600">Opened {shortDate(item.openedAt)}</span>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {/* The preview dialog: a PDF in the browser's viewer; the download only when it is allowed. */}
      {preview && <FilePreviewModal file={preview.file} open downloadable={preview.downloadable} onClose={() => setPreview(null)} />}
    </div>
  );
}
