// An award (medal) icon from the lucide-react icon set.
import { Award } from 'lucide-react';
// A small colored label.
import { Badge } from '@/components/ui';
// The possible certificate states and their readable names.
import { CERTIFICATE_STATUS, CERTIFICATE_STATUS_LABELS } from '@/constants/training';
// Date helpers: formatDate gives a date like "5 Mar 2026", formatRelative gives text like "in 3 months".
import { formatDate, formatRelative } from '@/lib/dates';
// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';

// The badge color for each certificate state: green, orange or red.
const STATUS_VARIANTS = {
  [CERTIFICATE_STATUS.ACTIVE]: 'success',
  [CERTIFICATE_STATUS.EXPIRING]: 'warning',
  [CERTIFICATE_STATUS.EXPIRED]: 'danger',
};

/** One certificate: the course, when it was issued and when it ends. */
// certificate: the certificate data to show.
export default function CertificateItem({ certificate }) {
  // true when the certificate is no longer valid. Used for the grey icon and the "Expired" text.
  const isExpired = certificate.status === CERTIFICATE_STATUS.EXPIRED;

  // An <article> styled as a framed award: a cartoon card (the frame) with a small gap,
  // and a dashed wood line inside it (the mount of the certificate).
  return (
    <article className="card p-1.5">
      {/* The inside of the frame: the medal on the left and the text on the right. */}
      <div className="flex items-start gap-3 rounded-2xl border-2 border-dashed border-wood-500/60 p-3 sm:p-3.5">
        {/* The medal. cn() picks grey parchment for an expired certificate and sunny gold otherwise. */}
        {/* rounded-full, the ink outline and the ink base make it look like a round medal. */}
        <span
          className={cn(
            'grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink shadow-[0_2px_0_0_var(--color-ink)]',
            isExpired ? 'bg-slate-200 text-slate-500' : 'bg-sun-300 text-ink',
          )}
        >
          {/* aria-hidden: the icon is only decoration, so screen readers skip it. */}
          <Award className="size-5" aria-hidden="true" />
        </span>
        {/* The text part. min-w-0 lets long text wrap inside the flex row. */}
        <div className="min-w-0 flex-1">
          {/* The course title and the status badge on one row. They wrap when there is no room. */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="font-semibold text-ink">{certificate.course.title}</h3>
            {/* dot: a small colored dot before the text. */}
            <Badge variant={STATUS_VARIANTS[certificate.status]} dot>
              {CERTIFICATE_STATUS_LABELS[certificate.status]}
            </Badge>
          </div>
          {/* The dates. {' '} keeps the space after the dot. */}
          <p className="mt-1 text-sm text-slate-600">
            Issued {formatDate(certificate.issuedAt)} ·{' '}
            {/* With an end date: "Expires" or "Expired", the date, and the relative time in brackets. */}
            {/* Without an end date: "Does not expire". */}
            {certificate.expiresAt
              ? `${isExpired ? 'Expired' : 'Expires'} ${formatDate(certificate.expiresAt)} (${formatRelative(certificate.expiresAt)})`
              : 'Does not expire'}
          </p>
          {/* A tip for certificates that are expiring or expired. */}
          {certificate.status !== CERTIFICATE_STATUS.ACTIVE && (
            <p className="mt-1 text-xs text-slate-500">Repeat the course to renew the certificate.</p>
          )}
        </div>
      </div>
    </article>
  );
}
