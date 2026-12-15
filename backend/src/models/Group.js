/**
 * Group: a named set of trainees, like "Full Stack Batch A" (Phase 3).
 *
 * A trainer or a manager makes a group of the trainees they manage; an admin
 * sees and changes every group. Phase 6 lets staff assign courses to a whole
 * group at once (each enrollment then records the group's id).
 *
 * The same fields as the frontend's mock row (client/src/data/groups.js):
 *   name, description, ownerId, memberIds, status, archivedAt (+ createdAt, updatedAt).
 *
 * memberIds is an array inside the group document (embedded), not a separate
 * collection: a group has at most 200 members, so the document stays small,
 * and the group page reads everything in one query.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { GROUP_STATUS } = require('./enums');

const MAX_MEMBERS = 200;

const groupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    // The staff member who made the group. Only they (and admins) see it.
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    memberIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
      validate: { validator: (ids) => ids.length <= MAX_MEMBERS, message: `A group has ${MAX_MEMBERS} members or fewer.` },
    },
    status: { type: String, enum: Object.values(GROUP_STATUS), default: GROUP_STATUS.ACTIVE },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// One owner cannot have two groups with the same name (case ignored: "Batch A" = "batch a").
groupSchema.index({ ownerId: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
// "Which groups is this trainee in?" (the trainee profile, and removing a deleted user).
groupSchema.index({ memberIds: 1 });

groupSchema.plugin(toJSON);

module.exports = model('Group', groupSchema);
module.exports.MAX_MEMBERS = MAX_MEMBERS;
