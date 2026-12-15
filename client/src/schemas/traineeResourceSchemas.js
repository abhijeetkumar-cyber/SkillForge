// zod makes the rules of the form.
import { z } from 'zod';
// The categories of a trainee resource (Reference document, Policy, ...).
import { TRAINEE_RESOURCE_CATEGORIES } from '@/constants/courses';

/*
 * The "Add resource" form of a manager, trainer or admin for one trainee. The form validates with
 * this schema, and the API checks the same rules again. A PDF itself is checked by fileStorageService and the server.
 * Kinds:
 *   pdf    an uploaded PDF (uploaded to the file storage through the API); "downloadable" says if the trainee may download it
 *   video  a video link (YouTube, Vimeo, a company video page)
 *   link   any other web page
 * Trainee resources are not course lessons: they are extra material for one person.
 */

// The kinds, in the order of the form's choice.
export const TRAINEE_RESOURCE_KINDS = Object.freeze([
  { id: 'pdf', label: 'PDF file' },
  { id: 'video', label: 'Video link' },
  { id: 'link', label: 'External link' },
]);

// A lookup from kind id to label.
export const TRAINEE_RESOURCE_KIND_LABELS = Object.freeze(Object.fromEntries(TRAINEE_RESOURCE_KINDS.map((item) => [item.id, item.label])));

// The fields of the form (the file is not a form value: the page passes it next to the values).
const resourceFields = z.object({
  kind: z.enum(TRAINEE_RESOURCE_KINDS.map((item) => item.id), { error: 'Choose the kind of resource.' }).default('pdf'),
  title: z.string().trim().min(3, 'Enter a title (3 characters or more).').max(120, 'Use 120 characters or fewer.'),
  description: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
  categoryId: z.enum(TRAINEE_RESOURCE_CATEGORIES.map((item) => item.id), { error: 'Choose a category.' }),
  // The address of a video or a link. Empty for a PDF.
  url: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
  downloadable: z.boolean().default(true),
  instructions: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
});

/** true when the text is an http or https address. */
function isWebAddress(text) {
  try {
    // new URL() throws for text that is not an address.
    const address = new URL(text);
    return address.protocol === 'https:' || address.protocol === 'http:';
  } catch {
    return false;
  }
}

// A video or a link needs a web address.
export const traineeResourceSchema = resourceFields.refine((values) => values.kind === 'pdf' || isWebAddress(values.url), {
  error: 'Enter a web address that starts with https://',
  path: ['url'],
});
