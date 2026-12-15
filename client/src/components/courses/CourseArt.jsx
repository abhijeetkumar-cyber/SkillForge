// useQuery loads the address of the course picture.
import { useQuery } from '@tanstack/react-query';
// The topic look (icon and band shade).
import { topicLook } from '@/components/courses/topicLooks';
// cn joins CSS class names.
import { cn } from '@/lib/cn';
// The cache keys.
import { queryKeys, PICTURE_LINK_QUERY } from '@/lib/queryClient';
// The address of a stored file.
import { getFileUrl } from '@/services/fileStorageService';

/**
 * The artwork of a course. When the trainer uploaded a course picture (thumbnailFileId) and this person
 * may open it, the picture shows. Otherwise a drawn forest band: the topic's deep green, three pine
 * shapes, a thin gold line and the topic icon in soft gold. Decoration only (the title says the same).
 *
 * course: { categoryId, thumbnailFileId }. className: the size (the parent sets the height).
 */
export default function CourseArt({ course, className }) {
  const look = topicLook(course.categoryId);
  const Icon = look.icon;
  // retry false: a picture this person may not open (404) falls back to the drawing at once.
  const picture = useQuery({
    queryKey: queryKeys.fileUrl(course.thumbnailFileId),
    queryFn: () => getFileUrl(course.thumbnailFileId),
    enabled: Boolean(course.thumbnailFileId),
    // The link expires after 5 minutes: refresh it before that (PICTURE_LINK_QUERY).
    ...PICTURE_LINK_QUERY,
    retry: false,
  });
  return (
    <div className={cn('relative overflow-hidden', look.band, className)} aria-hidden="true">
      {picture.data?.url ? (
        <img src={picture.data.url} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <>
          {/* A soft light from the top right, like the light through the landing forest. */}
          <span className="absolute inset-0 bg-[radial-gradient(70%_120%_at_85%_-20%,color-mix(in_oklab,var(--color-gold-200)_28%,transparent),transparent_60%)]" />
          {/* Three pines along the bottom edge. */}
          <svg viewBox="0 0 200 60" preserveAspectRatio="xMaxYMax meet" className="absolute right-0 bottom-0 h-3/4 text-black/20">
            <path d="M110 60 L128 18 L146 60 Z M140 60 L162 6 L184 60 Z M170 60 L186 26 L202 60 Z" fill="currentColor" />
          </svg>
          {/* The topic icon in soft gold, in a thin gold circle. */}
          <span className="absolute top-1/2 left-5 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-gold-500/40 bg-black/10 text-gold-200">
            <Icon className="size-5" />
          </span>
        </>
      )}
      {/* A thin gold line along the bottom of the band. */}
      <span className="absolute inset-x-0 bottom-0 h-px bg-gold-500/40" />
    </div>
  );
}
