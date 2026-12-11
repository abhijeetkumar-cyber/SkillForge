// Icons from the lucide-react icon set. Each resource type gets its own icon.
import { BookOpenText, ExternalLink, FileText, GraduationCap, PlayCircle, Trash2, Video } from 'lucide-react';
// Shared UI building blocks: a small label (Badge), a button and a box with a border (Card).
import { Badge, Button, Card } from '@/components/ui';
// cn joins CSS class names and skips empty ones.
import { cn } from '@/lib/cn';
// The readable topic names, the list of resource types, and the readable type names.
import { RESOURCE_TOPIC_LABELS, RESOURCE_TYPES, RESOURCE_TYPE_LABELS } from '@/constants/resources';
// A helper that finds the video id in a YouTube link (or returns nothing for other links).
import { getYouTubeVideoId } from '@/lib/linkProviders';

// Which icon belongs to which resource type.
// The square brackets use the value of the constant as the object key.
const TYPE_ICONS = {
  [RESOURCE_TYPES.VIDEO_COURSE]: PlayCircle,
  [RESOURCE_TYPES.ONLINE_COURSE]: GraduationCap,
  [RESOURCE_TYPES.DOCUMENTATION]: BookOpenText,
  [RESOURCE_TYPES.ARTICLE]: FileText,
  [RESOURCE_TYPES.VIDEO]: Video,
};

// The colours of each resource type, all from the landing palette (deep greens, emerald, gold).
// band: the thin colour line at the top of the card.
// tint: the deep green behind the icon when the link has no picture (soft gold icon, ivory text).
// tag:  the colours of the type label (each keeps a contrast of 4.5:1 or more).
const TYPE_COLOURS = {
  [RESOURCE_TYPES.VIDEO_COURSE]: { band: 'bg-gold-500', tint: 'bg-[linear-gradient(135deg,#173d32,#24503f)]', tag: 'border-gold-500/40 bg-gold-200/40 text-gold-700' },
  [RESOURCE_TYPES.ONLINE_COURSE]: { band: 'bg-forest-700', tint: 'bg-[linear-gradient(135deg,#102c25,#286b50)]', tag: 'border-forest-700/20 bg-forest-100 text-forest-700' },
  [RESOURCE_TYPES.DOCUMENTATION]: { band: 'bg-forest-900', tint: 'bg-[linear-gradient(135deg,#132f28,#2f4f43)]', tag: 'border-slate-200 bg-slate-100 text-slate-700' },
  [RESOURCE_TYPES.ARTICLE]: { band: 'bg-gold-200', tint: 'bg-[linear-gradient(135deg,#1b3b30,#41583b)]', tag: 'border-gold-500/30 bg-ivory-50 text-gold-700' },
  [RESOURCE_TYPES.VIDEO]: { band: 'bg-[#3f8a68]', tint: 'bg-[linear-gradient(135deg,#163a33,#2a5547)]', tag: 'border-forest-700/20 bg-white text-forest-700' },
};

/**
 * One learning resource. The whole card opens the link in a new tab.
 * A YouTube link shows the video's thumbnail; other links show an icon.
 */
// resource: the resource data to show. onRemove: a function from the parent, called with this resource.
export default function ResourceCard({ resource, onRemove }) {
  // The YouTube video id, or nothing when the link is not a YouTube video.
  const videoId = getYouTubeVideoId(resource.url);
  // The icon component for this type. Fall back to FileText for an unknown type.
  // The name starts with a capital letter, so JSX treats <TypeIcon /> as a component.
  const TypeIcon = TYPE_ICONS[resource.resourceType] ?? FileText;
  // The cover colours for this type. Fall back to the article colours for an unknown type.
  const colours = TYPE_COLOURS[resource.resourceType] ?? TYPE_COLOURS[RESOURCE_TYPES.ARTICLE];
  // Who the resource is for: "Everyone" when no department is set,
  // otherwise the department names joined with commas.
  const audience =
    resource.departments.length === 0 ? 'Everyone' : resource.departments.map((department) => department.name).join(', ');

  // A Card rendered as an <article> element, with no inner padding. It looks like a book cover.
  // interactive: adds a hover lift (card-lift). relative: the stretched link below fills this box.
  // group: lets the thumbnail react when the mouse is anywhere over the card.
  return (
    <Card as="article" padding="none" interactive className="group relative flex flex-col overflow-hidden">
      {/* The coloured cover band at the top, with an ink line under it. Decoration only. */}
      <div className={cn('h-1', colours.band)} aria-hidden="true" />
      {/* A fixed 16:9 box with an ink line under it. The YouTube image is 4:3 with black bars, so
          "object-cover" crops it to the box instead of making the box taller. */}
      <div className={cn('relative aspect-video overflow-hidden', colours.tint)}>
        {/* A YouTube link shows the thumbnail image. Other links show the type icon and the website name. */}
        {videoId ? (
          // The title below says what the video is, so the image is decorative.
          // alt="" tells screen readers to skip it. loading="lazy" loads it only when it scrolls into view.
          <img
            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            // On card hover the image zooms to 103% in 300ms (a mouse-only effect in Tailwind 4).
            // The box above clips the zoomed edges. No zoom for users who ask for less motion.
            className="absolute inset-0 size-full object-cover transition-[scale] duration-300 ease-out-strong group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
          />
        ) : (
          // The light type colour (from the box above) with the icon and the website name in the middle.
          <div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-ivory-50">
            {/* The type icon on a small light tile. */}
            <span className="grid size-14 place-items-center rounded-full border border-gold-500/40 bg-black/10 text-gold-200">
              <TypeIcon className="size-7" aria-hidden="true" />
            </span>
            {/* The website name in the rounded display font. */}
            <span className="text-sm font-medium">{resource.provider}</span>
          </div>
        )}
      </div>

      {/* The text part of the card. flex-1 lets it fill the rest of the card height. */}
      <div className="flex flex-1 flex-col p-4">
        {/* Two labels: the type (a tag in the cover colour, with its icon) and the audience. */}
        <div className="flex flex-wrap gap-1.5">
          <span className={cn('toon-tag inline-flex items-center gap-1 whitespace-nowrap', colours.tag)}>
            {/* The icon is decoration, the text names the type. */}
            <TypeIcon className="size-3.5" aria-hidden="true" />
            {RESOURCE_TYPE_LABELS[resource.resourceType]}
          </span>
          {/* Green for "Everyone", grey for a list of departments. */}
          <Badge variant={resource.departments.length === 0 ? 'success' : 'neutral'}>{audience}</Badge>
        </div>

        {/* The topic, in small capital letters. */}
        <p className="grove-eyebrow mt-3">
          {RESOURCE_TOPIC_LABELS[resource.topicId]}
        </p>
        {/* The title, which is also the link. */}
        <h3 className="mt-1 text-lg leading-snug">
          {/* "after:absolute after:inset-0" stretches the link over the whole card. */}
          {/* target="_blank" opens a new tab. rel="noopener noreferrer" stops the new page from */}
          {/* controlling this tab and from seeing which page sent the visitor. */}
          {/* The sr-only span is read by screen readers only, so they know a new tab opens. */}
          <a
            href={resource.url}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded after:absolute after:inset-0 hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500"
          >
            {resource.title}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </h3>
        {/* The description, only when there is one. line-clamp-3 cuts it after 3 lines. */}
        {resource.description && <p className="mt-1 line-clamp-3 text-sm text-slate-600">{resource.description}</p>}

        {/* The bottom row. mt-auto pushes it to the bottom of the card. */}
        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          {/* Left side: the website and who added it. min-w-0 lets long text get narrower and truncate. */}
          <div className="min-w-0 text-xs text-slate-500">
            {/* The website name with a small "external link" icon. */}
            <p className="flex items-center gap-1 font-medium text-slate-700">
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              {/* truncate cuts long text with "…" on one line. */}
              <span className="truncate">{resource.provider}</span>
            </p>
            {/* Who added the resource, when that is known. */}
            {resource.uploadedBy && <p className="mt-0.5 truncate">Added by {resource.uploadedBy.name}</p>}
          </div>
          {/* Right side: the remove button, only when the API says this person may remove it. */}
          {resource.permissions.canRemove && (
            // "relative z-10" puts the button above the stretched link.
            // size="icon" makes a square button with only the icon, so aria-label gives it a name.
            // onClick tells the parent which resource to remove. The parent opens the confirm dialog.
            <Button
              size="icon"
              variant="ghost"
              leftIcon={Trash2}
              aria-label={`Remove ${resource.title}`}
              className="relative z-10 shrink-0 text-slate-500 hover:text-red-700"
              onClick={() => onRemove(resource)}
            />
          )}
        </div>
      </div>
    </Card>
  );
}
