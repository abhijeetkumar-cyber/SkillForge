/**
 * Request schemas of /api/groups (Phase 3): the rules and messages of
 * client/src/schemas/groupSchemas.js groupSchema. Whether each member is a
 * trainee the viewer manages is checked in services/group.service.js.
 */

const { z } = require('./common');
const { GROUP_STATUS } = require('../models/enums');

/** POST /groups and PATCH /groups/:id */
const groupBody = z.strictObject({
  name: z.string({ error: 'Enter a group name (3 characters or more).' }).trim().min(3, 'Enter a group name (3 characters or more).').max(80, 'Use 80 characters or fewer.'),
  description: z.string().trim().max(500, 'Use 500 characters or fewer.').default(''),
  memberIds: z.array(z.string().min(1), { error: 'A group can only have trainees that you manage.' }).max(200, 'A group has 200 members or fewer.').default([]),
});

/** GET /groups?status=active|archived&search=  No status: active groups. status= (empty): both. */
const groupListQuery = z.object({
  status: z.enum([...Object.values(GROUP_STATUS), ''], { error: 'Choose active or archived.' }).default(GROUP_STATUS.ACTIVE),
  search: z.string().max(100, 'Use 100 characters or fewer.').default(''),
});

module.exports = { groupBody, groupListQuery };
