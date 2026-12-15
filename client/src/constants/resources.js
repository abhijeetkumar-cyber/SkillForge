/**
 * Values for learning resources. The same strings are stored in the database
 * (the backend keeps the same values) and sent by the API, so compare against these
 * constants instead of typing 'article' by hand.
 */

// The kinds of resource. Object.freeze() makes the object read-only.
export const RESOURCE_TYPES = Object.freeze({
  // A course made of videos, like a YouTube playlist.
  VIDEO_COURSE: 'video-course',
  // An interactive course on a learning website.
  ONLINE_COURSE: 'online-course',
  // Official reference pages of a tool or a rule.
  DOCUMENTATION: 'documentation',
  // A single article or tutorial page.
  ARTICLE: 'article',
  // A video file kept in SkillForge's own storage. Needs Backblaze B2 storage (GET /api/storage/status).
  VIDEO: 'video',
});

// The text to show for each type. The keys in square brackets are computed:
// [RESOURCE_TYPES.ARTICLE] becomes the key 'article'.
export const RESOURCE_TYPE_LABELS = Object.freeze({
  [RESOURCE_TYPES.VIDEO_COURSE]: 'Video course',
  [RESOURCE_TYPES.ONLINE_COURSE]: 'Online course',
  [RESOURCE_TYPES.DOCUMENTATION]: 'Documentation',
  [RESOURCE_TYPES.ARTICLE]: 'Article or tutorial',
  [RESOURCE_TYPES.VIDEO]: 'Uploaded video',
});

/** The types someone can add as a link today. */
// Every type except VIDEO, which needs file storage. The zod schema of the
// "Add a link" form accepts only the values in this array.
export const LINK_RESOURCE_TYPES = Object.freeze([
  RESOURCE_TYPES.VIDEO_COURSE,
  RESOURCE_TYPES.ONLINE_COURSE,
  RESOURCE_TYPES.DOCUMENTATION,
  RESOURCE_TYPES.ARTICLE,
]);

/** Where the content lives: on another website, or in SkillForge's storage. */
export const RESOURCE_SOURCES = Object.freeze({
  // The resource is a link to another website.
  LINK: 'link',
  // The resource is a file in SkillForge's storage (Phase 2).
  UPLOAD: 'upload',
});

// The life cycle of a resource.
export const RESOURCE_STATUS = Object.freeze({
  // Not ready yet: only the person who added it and admins see it.
  DRAFT: 'draft',
  // Visible to the people it is for.
  PUBLISHED: 'published',
  // Kept for records, but hidden from normal users.
  ARCHIVED: 'archived',
});

// The topics a resource can belong to. Each topic has a fixed id (stored in
// the database) and a label (shown in the interface).
// An array keeps the order of the filter buttons and the form options.
export const RESOURCE_TOPICS = Object.freeze([
  { id: 'hr-policies', label: 'HR and company policies' },
  { id: 'software-engineering', label: 'Software engineering' },
  { id: 'ai-data', label: 'AI and data' },
  { id: 'security', label: 'Security and compliance' },
  { id: 'leadership', label: 'Leadership and management' },
  { id: 'sales', label: 'Sales and customer skills' },
  { id: 'finance-operations', label: 'Finance and operations' },
]);

// A lookup object from topic id to label, like { 'ai-data': 'AI and data' }.
export const RESOURCE_TOPIC_LABELS = Object.freeze(
  // map() turns each topic into an [id, label] pair, and
  // Object.fromEntries() turns the list of pairs into an object.
  Object.fromEntries(RESOURCE_TOPICS.map((topic) => [topic.id, topic.label])),
);
