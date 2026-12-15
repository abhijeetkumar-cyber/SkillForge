/**
 * The shared learning library (Phase 5): the backend of the mock's
 * client/src/services/resourceService.js. Links to other websites that the
 * learning team picked or that staff added.
 *
 * Who sees what (the mock's canViewResource):
 *   - an admin sees every resource, also drafts and archived ones;
 *   - the person who added a resource always sees it;
 *   - everyone else sees published resources for the whole company (no departments)
 *     or for their department; a manager also sees the departments of their team.
 * The person who added a resource, or an admin, may remove it.
 */

const mongoose = require('mongoose');
const { Resource, Department, User } = require('../models');
const { ROLES, RESOURCE_SOURCES, RESOURCE_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { getLinkProvider, normalizeLink } = require('../utils/links');
const { recordAudit } = require('./audit.service');
const { iso, nameRef } = require('./presenters');
const { releaseFiles } = require('./file.service');

const resourceNotFound = () => new ApiError({ status: 404, code: 'RESOURCE_NOT_FOUND', message: 'This resource no longer exists.' });

/** The departments whose resources this user may see: their own, plus their team's for a manager. */
async function visibleDepartmentIds(user) {
  const ids = new Set([String(user.departmentId)]);
  if (user.role === ROLES.MANAGER) {
    for (const id of await User.distinct('departmentId', { managerId: user._id })) ids.add(String(id));
  }
  return ids;
}

/** true when this user may see this resource (allowed: the result of visibleDepartmentIds). */
function canViewResource(user, resource, allowed) {
  if (user.role === ROLES.ADMIN) return true;
  if (String(resource.uploadedById) === String(user._id)) return true;
  if (resource.status !== RESOURCE_STATUS.PUBLISHED) return false;
  if (resource.departmentIds.length === 0) return true;
  return resource.departmentIds.some((id) => allowed.has(String(id)));
}

const canRemoveResource = (user, resource) => user.role === ROLES.ADMIN || String(resource.uploadedById) === String(user._id);

/** One resource as the mock sends it (names joined in; no storage details). */
function toPublicResource(resource, user, { departments, people }) {
  return {
    id: String(resource._id),
    title: resource.title,
    description: resource.description ?? '',
    resourceType: resource.resourceType,
    source: resource.source,
    url: resource.url ?? null,
    provider: resource.provider ?? null,
    topicId: resource.topicId,
    departmentIds: resource.departmentIds.map(String),
    // Uploaded library files are not built (the mock has no upload form), so these stay null.
    fileName: null,
    mimeType: null,
    fileSize: null,
    status: resource.status,
    version: resource.version,
    uploadedAt: iso(resource.uploadedAt),
    departments: resource.departmentIds
      .map((id) => departments.get(String(id)))
      .filter(Boolean)
      .map((department) => ({ id: String(department._id), name: department.name })),
    uploadedBy: nameRef(people.get(String(resource.uploadedById))),
    permissions: { canRemove: canRemoveResource(user, resource) },
  };
}

/** The departments and people that a list of resources names, for toPublicResource. */
async function namesFor(resources) {
  const departmentIds = [...new Set(resources.flatMap((resource) => resource.departmentIds.map(String)))];
  const personIds = [...new Set(resources.map((resource) => String(resource.uploadedById)))];
  const [departments, people] = await Promise.all([
    Department.find({ _id: mongoose.trusted({ $in: departmentIds }) }).select('name').lean(),
    User.find({ _id: mongoose.trusted({ $in: personIds }) }).select('name').lean(),
  ]);
  return { departments: new Map(departments.map((row) => [String(row._id), row])), people: new Map(people.map((row) => [String(row._id), row])) };
}

/** GET /resources → { items: [resource], total }   newest first, only what the user may see */
async function listResources(user) {
  const [rows, allowed] = await Promise.all([Resource.find().sort({ uploadedAt: -1, _id: -1 }).lean(), visibleDepartmentIds(user)]);
  const visible = rows.filter((resource) => canViewResource(user, resource, allowed));
  const names = await namesFor(visible);
  const items = visible.map((resource) => toPublicResource(resource, user, names));
  return { items, total: items.length };
}

/**
 * POST /resources  Body: { title, url, resourceType, topicId, departmentIds, description } → 201 resource
 * Every logged-in role can add a link. 409 RESOURCE_LINK_EXISTS (field url)   422
 */
async function addResourceLink(user, values, { ctx }) {
  const departmentIds = [...new Set(values.departmentIds)];
  if ((await Department.countDocuments({ _id: mongoose.trusted({ $in: departmentIds }) })) !== departmentIds.length) {
    throw new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose departments from the list.', field: 'departmentIds' });
  }
  const urlKey = normalizeLink(values.url);
  const linkExists = (title) =>
    new ApiError({ status: 409, code: 'RESOURCE_LINK_EXISTS', message: `This link is already in the library as "${title}".`, field: 'url' });
  const duplicate = await Resource.findOne({ urlKey }).select('title');
  if (duplicate) throw linkExists(duplicate.title);

  let resource;
  try {
    resource = await Resource.create({
      title: values.title,
      description: values.description,
      resourceType: values.resourceType,
      source: RESOURCE_SOURCES.LINK,
      url: values.url,
      urlKey,
      provider: getLinkProvider(values.url),
      topicId: values.topicId,
      departmentIds,
      status: RESOURCE_STATUS.PUBLISHED, // a new link shows at once
      uploadedById: user._id,
    });
  } catch (error) {
    // The same link added at the same moment: the unique index decides.
    if (error.code === 11000) throw linkExists((await Resource.findOne({ urlKey }).select('title'))?.title ?? values.title);
    throw error;
  }
  await recordAudit({ actor: user, action: 'resource.create', target: { type: 'resource', id: resource._id }, changes: { title: resource.title, url: resource.url }, ctx });
  return toPublicResource(resource, user, await namesFor([resource]));
}

/** DELETE /resources/:id → 204   403 FORBIDDEN (someone else's)   404 RESOURCE_NOT_FOUND (also when the user cannot see it) */
async function removeResource(user, id, { ctx }) {
  const resource = mongoose.isValidObjectId(id) ? await Resource.findById(id) : null;
  if (!resource || !canViewResource(user, resource, await visibleDepartmentIds(user))) throw resourceNotFound();
  if (!canRemoveResource(user, resource)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'Only the person who added this resource, or an admin, can remove it.' });
  }
  await Resource.deleteOne({ _id: resource._id });
  await releaseFiles([resource.fileId]);
  await recordAudit({ actor: user, action: 'resource.delete', target: { type: 'resource', id: resource._id }, changes: { title: resource.title }, ctx });
}

/** How many library resources are for this department (the department delete checks it). */
const countResourcesForDepartment = (departmentId) => Resource.countDocuments({ departmentIds: departmentId });

module.exports = { listResources, addResourceLink, removeResource, countResourcesForDepartment };
