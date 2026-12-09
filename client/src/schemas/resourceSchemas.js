// zod is a library to describe the shape of data and check it.
import { z } from 'zod';
// The allowed link types and topics. The schema accepts only these values.
import { LINK_RESOURCE_TYPES, RESOURCE_TOPICS } from '@/constants/resources';

/**
 * The "Add a link" form. The mock API checks the same schema again, and in
 * Phase 2 the Express API imports it too: one set of rules in both places.
 */
// z.object() describes an object and the rules for each of its fields.
export const resourceLinkSchema = z.object({
  // The title of the resource.
  title: z
    // It must be a string.
    .string()
    // Remove spaces at the start and the end.
    .trim()
    // At least 3 characters, so the title says something.
    .min(3, 'Use at least 3 characters.')
    // At most 120 characters, so it fits on a card.
    .max(120, 'Use 120 characters or fewer.'),
  // The web address of the resource.
  url: z
    // It must be a string.
    .string()
    // Remove spaces at the start and the end (common when people paste a link).
    .trim()
    // The field must not be empty.
    .min(1, 'Enter the link.')
    // Only https links to a real domain. This also blocks "javascript:" links.
    // pipe() runs the URL check only after the steps above pass.
    // "protocol" must match the regex /^https$/, so "http" is rejected.
    // "hostname" must look like a domain name (like example.com), so "localhost" is rejected.
    .pipe(z.url({ protocol: /^https$/, hostname: z.regexes.domain, error: 'Enter a full link that starts with https://' })),
  // The type of resource. z.enum() accepts only the values in the list.
  resourceType: z.enum(LINK_RESOURCE_TYPES, { error: 'Choose a type.' }),
  // The topic. z.enum() needs plain strings, so map() takes the id of each topic object.
  topicId: z.enum(
    RESOURCE_TOPICS.map((topic) => topic.id),
    { error: 'Choose a topic.' },
  ),
  // A group of checkboxes gives an array, but can give false when none is
  // ticked. Turn every value into an array. Empty means "everyone".
  // preprocess() changes the raw value first, then the second schema checks the result.
  departmentIds: z.preprocess(
    // Already an array: keep it. One value: put it in an array. Nothing (false or empty): [].
    (value) => (Array.isArray(value) ? value : value ? [value] : []),
    // The result must be an array of strings. The service checks that each id is a real department.
    z.array(z.string()),
  ),
  // An optional description: it may be empty, but trimmed and at most 300 characters.
  description: z.string().trim().max(300, 'Use 300 characters or fewer.'),
});
