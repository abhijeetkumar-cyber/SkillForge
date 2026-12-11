// The plain status label.
import { Tag } from '@/components/staff';
// The course statuses and their words.
import { COURSE_STATUS, COURSE_STATUS_LABELS } from '@/constants/courses';

// The tone of each status.
const TONES = { [COURSE_STATUS.DRAFT]: 'amber', [COURSE_STATUS.PUBLISHED]: 'green', [COURSE_STATUS.ARCHIVED]: 'neutral' };

/** "Draft", "Published" or "Archived", and "Unpublished changes" when the course has a draft. */
export default function CourseStatusTag({ status, hasChanges = false }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Tag tone={TONES[status]}>{COURSE_STATUS_LABELS[status]}</Tag>
      {/* A draft course is all unpublished, so the extra tag shows only on published and archived courses. */}
      {hasChanges && status !== COURSE_STATUS.DRAFT && <Tag tone="blue">Unpublished changes</Tag>}
    </span>
  );
}
