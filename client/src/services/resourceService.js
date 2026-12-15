// The one function that calls the SkillForge API (same origin, session cookie).
import { api } from '@/lib/apiClient';

/*
 * The shared resource library through the API (Phase 9; backend Phase 5).
 * The library holds links to other websites (no uploads). The server decides who sees what:
 * an admin sees every resource, the person who added a resource always sees it, everyone else
 * sees published resources for the whole company or for their department (a manager also sees
 * the departments of their team).
 *
 *   GET    /api/resources       listResources()            { items: [resource], total }
 *   POST   /api/resources       addResourceLink(values)    201 resource
 *   DELETE /api/resources/:id   removeResource(id)         204 no body
 *
 * The resource: { id, title, description, resourceType, source, url, provider, topicId, departmentIds,
 *   fileName, mimeType, fileSize (always null), status, version, uploadedAt, departments: [{ id, name }],
 *   uploadedBy: { id, name }, permissions: { canRemove } }.
 */

/**
 * GET /api/resources
 * 200: { items: [resource], total }   newest first, only what the caller may see
 * 401: UNAUTHENTICATED
 */
export function listResources() {
  // The library of the logged-in user.
  return api.get('/resources');
}

/**
 * POST /api/resources
 * Body: { title, url, resourceType, topicId, departmentIds, description }
 *       departmentIds empty: the whole company. url: an https:// link to a real domain.
 * 201:  resource (published at once)
 * 409:  RESOURCE_LINK_EXISTS (field "url"; the same link in another spelling too)
 * 422:  VALIDATION_ERROR (field of the first problem)
 */
export function addResourceLink({ title, url, resourceType, topicId, departmentIds, description }) {
  // Only the fields the server knows (it refuses unknown fields).
  // A form with no ticked department may give false instead of a list: send an empty list.
  return api.post('/resources', {
    title,
    url,
    resourceType,
    topicId,
    departmentIds: Array.isArray(departmentIds) ? departmentIds : departmentIds ? [departmentIds] : [],
    description: description ?? '',
  });
}

/**
 * DELETE /api/resources/:id
 * 204: no body (the apiClient returns null)
 * 403: FORBIDDEN (someone else's resource, and not an admin)
 * 404: RESOURCE_NOT_FOUND (also when the caller cannot see it)
 */
export function removeResource(id) {
  // The person who added it, or an admin.
  return api.delete(`/resources/${id}`);
}
