/**
 * Request schemas of the resource library and of the resources for one trainee
 * (Phase 5): the rules and messages of client/src/schemas/resourceSchemas.js and
 * traineeResourceSchemas.js, written again for the backend (ADR-011 §5).
 */

const { z, objectId } = require('./common');
const { LINK_RESOURCE_TYPES, RESOURCE_TOPICS, TRAINEE_RESOURCE_KINDS, TRAINEE_RESOURCE_CATEGORIES } = require('../models/enums');

/** POST /resources: the "Add a link" form. Only https links to a real domain (no localhost, no javascript:). */
const resourceLinkBody = z.strictObject({
  title: z.string({ error: 'Use at least 3 characters.' }).trim().min(3, 'Use at least 3 characters.').max(120, 'Use 120 characters or fewer.'),
  url: z
    .string({ error: 'Enter the link.' })
    .trim()
    .min(1, 'Enter the link.')
    .max(2000, 'Use 2000 characters or fewer.')
    .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'Enter a full link that starts with https://' })),
  resourceType: z.enum(LINK_RESOURCE_TYPES, { error: 'Choose a type.' }),
  topicId: z.enum(RESOURCE_TOPICS, { error: 'Choose a topic.' }),
  // A group of checkboxes may send one value or false; every value becomes an array. Empty: everyone.
  departmentIds: z.preprocess(
    (value) => (Array.isArray(value) ? value : value ? [value] : []),
    z.array(objectId('Choose departments from the list.')).max(50, 'Choose departments from the list.'),
  ),
  description: z.string().trim().max(300, 'Use 300 characters or fewer.').default(''),
});

/** true when the text is an http or https address (the frontend's isWebAddress). */
function isWebAddress(text) {
  try {
    const address = new URL(text);
    return address.protocol === 'https:' || address.protocol === 'http:';
  } catch {
    return false;
  }
}

/** POST /users/:userId/resources and PATCH /trainee-resources/:id. A PDF names an uploaded file. */
const traineeResourceBody = z
  .strictObject({
    kind: z.enum(TRAINEE_RESOURCE_KINDS, { error: 'Choose the kind of resource.' }).default('pdf'),
    title: z.string({ error: 'Enter a title (3 characters or more).' }).trim().min(3, 'Enter a title (3 characters or more).').max(120, 'Use 120 characters or fewer.'),
    description: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
    categoryId: z.enum(TRAINEE_RESOURCE_CATEGORIES, { error: 'Choose a category.' }),
    url: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
    downloadable: z.boolean({ error: 'Choose yes or no.' }).default(true),
    instructions: z.string().trim().max(1000, 'Use 1000 characters or fewer.').default(''),
    fileId: z.preprocess((value) => (value === '' || value === undefined ? null : value), objectId('Upload the PDF first.').nullable()),
  })
  .refine((values) => values.kind === 'pdf' || isWebAddress(values.url), { error: 'Enter a web address that starts with https://', path: ['url'] });

/** GET /trainee-resources?search=&traineeId=&kind= */
const traineeResourceListQuery = z.object({
  search: z.string().max(100, 'Use 100 characters or fewer.').default(''),
  traineeId: z.string().max(24).default(''),
  kind: z.enum(['', ...TRAINEE_RESOURCE_KINDS], { error: 'Choose a kind.' }).default(''),
});

module.exports = { resourceLinkBody, traineeResourceBody, traineeResourceListQuery };
