// The role names, to compare roles without typing strings by hand.
import { ROLES } from '@/constants/roles';
// Fixed values for where a resource lives (link or upload) and its status (draft, published, archived).
import { RESOURCE_SOURCES, RESOURCE_STATUS } from '@/constants/resources';
// The mock "departments" table, to add department names and to check department ids.
import { departments } from '@/data/departments';
// The 39 checked links that every demo starts with. "as" renames the import in this file,
// so it is clear that these are the curated (hand-picked) rows.
import { resources as curatedResources } from '@/data/resources';
// The mock "users" table, to find uploaders and team members.
import { users } from '@/data/users';
// getLinkProvider names the website of a link (for example YouTube).
// normalizeLink makes two spellings of the same link look the same.
import { getLinkProvider, normalizeLink } from '@/lib/linkProviders';
// wait(ms) returns a Promise that resolves after ms milliseconds (fake network time).
import { wait } from '@/lib/wait';
// The zod schema of the "Add a link" form. The server checks the data with it again.
import { resourceLinkSchema } from '@/schemas/resourceSchemas';
// The error class that every service throws.
import { ApiError } from '@/services/apiError';
// Checks the session and gives back the logged-in user, like the auth middleware.
import { requireRequestUser } from '@/services/mockSession';

// Fake network time for each resource request, in milliseconds.
const LATENCY_MS = 600;

// ---------------------------------------------------------------------------
// Mock "database". The curated links come from src/data/resources.js. Links
// that people add, and the ids of removed links, are kept in localStorage,
// so they are still there after a reload (like rows in a real table).
// ---------------------------------------------------------------------------

// The localStorage key that holds the saved changes.
// The "skillforge.mock." start keeps it apart from other keys of the app.
const STORAGE_KEY = 'skillforge.mock.resources';

// Read the saved changes from localStorage when the module loads.
function loadChanges() {
  // try/catch: JSON.parse throws on broken text, and localStorage can be blocked.
  try {
    // Read the saved text and turn it back into an object.
    // getItem returns null when nothing is saved, and JSON.parse(null) gives null.
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    // "?." stops at null, and "??" uses an empty array when a list is missing.
    return { added: saved?.added ?? [], removedIds: saved?.removedIds ?? [] };
  } catch {
    // Anything went wrong: start with no changes.
    return { added: [], removedIds: [] };
  }
}

// Write the current changes to localStorage after each add or remove.
function saveChanges() {
  try {
    // localStorage stores only text, so turn the object into a JSON string.
    localStorage.setItem(STORAGE_KEY, JSON.stringify(changes));
  } catch {
    // Blocked storage: the changes last until the page reloads.
  }
}

// The changes in memory: { added: [resource rows], removedIds: [ids] }.
// The functions above and below read and change this one object.
const changes = loadChanges();

// The full "table": the curated rows plus the added rows, without the removed ones.
function allResources() {
  // A Set makes the "is this id removed?" check fast.
  const removed = new Set(changes.removedIds);
  // Join the two arrays with the spread operator, then drop every removed row.
  // In Phase 2 this is one table, and a remove is a real DELETE in the database.
  return [...curatedResources, ...changes.added].filter((resource) => !removed.has(resource.id));
}

/** How many library resources are only for this department (organisationService checks it before a delete). */
export function countResourcesForDepartment(departmentId) {
  return allResources().filter((resource) => resource.departmentIds?.includes(departmentId)).length;
}

// ---------------------------------------------------------------------------
// Access rules. In Phase 2 these two functions move to the Express API,
// which applies them to every request. React only uses the result to show
// or hide buttons; hiding a button is not security.
// ---------------------------------------------------------------------------

/** The departments whose resources this user may see. */
function visibleDepartmentIds(user) {
  // Start with the user's own department.
  const ids = new Set([user.departmentId]);
  // A manager also sees what the people in their team see.
  if (user.role === ROLES.MANAGER) {
    // Find every user who reports to this manager, and add their department.
    // A Set ignores a department that is already in it.
    users.filter((member) => member.managerId === user.id).forEach((member) => ids.add(member.departmentId));
  }
  // Return the Set of department ids.
  return ids;
}

// true when this user may see this resource. The checks run from top to bottom,
// and the first "return" that runs gives the answer.
function canViewResource(user, resource) {
  // An admin sees every resource, also drafts and archived ones.
  if (user.role === ROLES.ADMIN) return true;
  // The person who added a resource always sees it.
  if (resource.uploadedById === user.id) return true;
  // Everyone else sees only published resources.
  if (resource.status !== RESOURCE_STATUS.PUBLISHED) return false;
  // No departments listed means the resource is for the whole company.
  if (resource.departmentIds.length === 0) return true;
  // Get the departments this user may see.
  const allowed = visibleDepartmentIds(user);
  // true when at least one department of the resource is in that list.
  return resource.departmentIds.some((id) => allowed.has(id));
}

/** The person who added a resource can remove it, and an admin can remove any. */
function canRemoveResource(user, resource) {
  // true for an admin, or for the person who added the resource.
  return user.role === ROLES.ADMIN || resource.uploadedById === user.id;
}

// ---------------------------------------------------------------------------
// The shape the API sends: names joined in, internal ids replaced.
// ---------------------------------------------------------------------------

function toPublicResource(resource, user) {
  // Take uploadedById out, and put every other field into "fields".
  const { uploadedById, ...fields } = resource;
  // Find the user who added the resource.
  const uploader = users.find((candidate) => candidate.id === uploadedById);

  // Build the object the page gets. In Phase 2 Prisma "include" joins the related rows.
  return {
    // Copy all the other fields of the resource.
    ...fields,
    // Turn the list of department ids into a list of { id, name } objects.
    departments: resource.departmentIds
      // Step 1: find the department row for each id (undefined when there is none).
      .map((id) => departments.find((department) => department.id === id))
      // Step 2: drop the undefined values. Boolean(undefined) is false.
      .filter(Boolean)
      // Step 3: keep only the id and the name of each department.
      .map(({ id, name }) => ({ id, name })),
    // The uploader as { id, name } only, or null when the user no longer exists.
    uploadedBy: uploader ? { id: uploader.id, name: uploader.name } : null,
    // What this user may do with the resource. The API works it out, so the
    // page does not need to know the rules.
    permissions: { canRemove: canRemoveResource(user, resource) },
  };
}

// ---------------------------------------------------------------------------
// Endpoints
// ---------------------------------------------------------------------------

/**
 * GET /api/resources
 * 200:     { items: [resource], total }   newest first, only what the user may see
 * 401:     UNAUTHENTICATED
 */
export async function listResources() {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Get the logged-in user, or throw a 401 error.
  const user = requireRequestUser();

  // Build the list in three steps.
  const items = allResources()
    // Step 1: keep only the resources this user may see.
    .filter((resource) => canViewResource(user, resource))
    // Step 2: newest first. ISO date strings sort in time order, so localeCompare works.
    // b before a gives the reverse (newest first) order.
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    // Step 3: turn each row into the public shape.
    .map((resource) => toPublicResource(resource, user));

  // Send the list and how many items it has. A real API can add paging later.
  return { items, total: items.length };
}

/**
 * POST /api/resources
 * Body:    { title, url, resourceType, topicId, departmentIds, description }
 * 201:     resource
 * 401:     UNAUTHENTICATED
 * 409:     RESOURCE_LINK_EXISTS (field "url")
 * 422:     VALIDATION_ERROR (field of the first problem)
 *
 * Every logged-in role can add a link. A file upload needs Supabase Storage.
 */
export async function addResourceLink(values) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Get the logged-in user, or throw a 401 error.
  const user = requireRequestUser();

  // The server checks the data again: never trust only the browser.
  // safeParse does not throw. It returns { success, data } or { success, error }.
  const parsed = resourceLinkSchema.safeParse(values);
  // The data breaks a rule of the schema.
  if (!parsed.success) {
    // Take the first problem from the list of issues.
    const [issue] = parsed.error.issues;
    // 422 Unprocessable Content, with the message and the field of that problem.
    throw new ApiError({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: issue.message,
      // issue.path is like ['title']. Its first part is the field name.
      field: issue.path[0] ?? null,
    });
  }
  // The checked and cleaned data (for example with spaces trimmed).
  const data = parsed.data;

  // All department ids that exist, in a Set for a fast check.
  const knownDepartments = new Set(departments.map((department) => department.id));
  // Reject the request when any chosen id is not a real department.
  // In Phase 2 a foreign key in PostgreSQL also blocks unknown ids.
  if (data.departmentIds.some((id) => !knownDepartments.has(id))) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose departments from the list.', field: 'departmentIds' });
  }

  // The link in its normal form, so small spelling changes do not hide a copy.
  const link = normalizeLink(data.url);
  // Look for a resource that already has the same link. Uploaded files have no url, so skip them.
  const duplicate = allResources().find((resource) => resource.url && normalizeLink(resource.url) === link);
  // The link is already in the library.
  if (duplicate) {
    // 409 Conflict: the new row clashes with a row that exists.
    // In Phase 2 a unique index on the normalized link can enforce this too.
    throw new ApiError({
      status: 409,
      code: 'RESOURCE_LINK_EXISTS',
      message: `This link is already in the library as "${duplicate.title}".`,
      field: 'url',
    });
  }

  // Build the new row. It has the same fields as the rows in src/data/resources.js.
  const resource = {
    // A unique id with a "res_" start (Phase 2: the database makes it).
    id: `res_${crypto.randomUUID()}`,
    title: data.title,
    description: data.description,
    resourceType: data.resourceType,
    // A link to another website, not an uploaded file.
    source: RESOURCE_SOURCES.LINK,
    url: data.url,
    // The website name, worked out from the link.
    provider: getLinkProvider(data.url),
    topicId: data.topicId,
    departmentIds: data.departmentIds,
    // The file fields stay empty for a link. Uploads fill them in Phase 2.
    fileName: null,
    storageBucket: null,
    storagePath: null,
    mimeType: null,
    fileSize: null,
    // A new link shows at once.
    status: RESOURCE_STATUS.PUBLISHED,
    // The first version of this resource.
    version: 1,
    // Who added it. This decides who can remove it later.
    uploadedById: user.id,
    // Now, as an ISO 8601 string.
    uploadedAt: new Date().toISOString(),
  };

  // Add the row to the list of added resources (Phase 2: prisma.resource.create()).
  changes.added.push(resource);
  // Keep it after a page reload.
  saveChanges();

  // Send the new resource in the public shape. The real API answers 201 Created.
  return toPublicResource(resource, user);
}

/**
 * DELETE /api/resources/:id
 * 204:     no body
 * 401:     UNAUTHENTICATED
 * 403:     FORBIDDEN   (someone else's resource, and not an admin)
 * 404:     RESOURCE_NOT_FOUND
 */
export async function removeResource(id) {
  // Pretend the request travels over the network.
  await wait(LATENCY_MS);
  // Get the logged-in user, or throw a 401 error.
  const user = requireRequestUser();

  // Find the resource with this id.
  const resource = allResources().find((candidate) => candidate.id === id);
  // A resource the user may not see gets the same 404 as one that does not
  // exist, so the answer does not reveal that it exists.
  if (!resource || !canViewResource(user, resource)) {
    // 404 Not Found.
    throw new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource no longer exists.' });
  }
  // The user can see it, but did not add it and is not an admin.
  if (!canRemoveResource(user, resource)) {
    // 403 Forbidden: you may not do this.
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the person who added this resource, or an admin, can remove it.' });
  }

  // Find where the resource is in the list of added resources. -1 means it is not there.
  const addedIndex = changes.added.findIndex((candidate) => candidate.id === id);
  // Not an added resource, so it is a curated one from the data file.
  if (addedIndex === -1) {
    // The data file cannot change, so remember its id as removed.
    changes.removedIds.push(id);
  } else {
    // An added resource: take it out of the list. splice(index, 1) removes one item.
    changes.added.splice(addedIndex, 1);
  }
  // Keep the change after a page reload.
  saveChanges();
  // No return value: the real API answers 204 No Content with an empty body.
  // In Phase 2: prisma.resource.delete({ where: { id } }).
}
