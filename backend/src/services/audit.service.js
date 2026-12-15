/**
 * Writes rows to the audit log: who did what, to what, from where.
 *
 * recordAudit() never throws: a failed audit write is logged, and the user's
 * request still succeeds. Never pass passwords, tokens or keys in `changes`.
 */

const mongoose = require('mongoose');
const { AuditLog, User } = require('../models');
const { logger } = require('../utils/logger');

/**
 * actor:  the user who acted (a User document or { _id, role }), or null
 * action: a dotted name, like 'invite.create'
 * target: { type, id }, like { type: 'invitation', id: '...' }
 * ctx:    { ip, userAgent } of the request (see requestContext())
 */
async function recordAudit({ actor = null, action, target = null, changes = null, ctx = {} }) {
  try {
    await AuditLog.create({
      actorId: actor?._id ?? null,
      actorRole: actor?.role ?? null,
      action,
      target: target ? { type: target.type, id: target.id ? String(target.id) : null } : undefined,
      changes,
      ip: ctx.ip ?? null,
      userAgent: ctx.userAgent ? String(ctx.userAgent).slice(0, 300) : null,
    });
  } catch (error) {
    logger.error({ err: error, action }, 'Could not write the audit log');
  }
}

/** The ip and user agent of a request, for sessions and audit rows. */
function requestContext(req) {
  return { ip: req.clientIp ?? null, userAgent: req.get('user-agent') ?? null };
}

/**
 * GET /admin/audit-logs?action=&actorId=&targetType=&targetId=&cursor=&limit= (admins; new endpoint, plan Section 4)
 *
 *   action      'user' matches user.update, user.deactivate ...; 'user.update' matches only that action
 *   cursor      the nextCursor of the page before: the next page starts after that row
 *   limit       1–100 rows (default 50)
 *
 * 200: { items: [{ id, at, action, actor: { id, name, role } | null, target: { type, id }, changes, ip, userAgent }], nextCursor }
 * Newest first. nextCursor is null on the last page. A deleted person shows as { id, name: null, role }.
 */
async function listAuditLogs({ action, actorId, targetType, targetId, cursor, limit = 50 } = {}) {
  const filter = {};
  if (action) filter.action = new RegExp(`^${action.replace(/\./g, '\\.')}(\\.|$)`);
  if (actorId) filter.actorId = new mongoose.Types.ObjectId(actorId);
  if (targetType) filter['target.type'] = targetType;
  if (targetId) filter['target.id'] = targetId;
  // ObjectIds grow with time, so "older than the cursor row" is "_id less than the cursor".
  if (cursor) filter._id = mongoose.trusted({ $lt: new mongoose.Types.ObjectId(cursor) });
  // trusted() marks the operators built here; every value was checked by the route's schema
  // (validators/organisation.validators.js auditLogQuery).
  const rows = await AuditLog.find(mongoose.trusted(filter)).sort({ _id: -1 }).limit(limit + 1).lean();
  // One row more than asked tells whether another page exists.
  const page = rows.slice(0, limit);
  // The actors' names in one query. A deleted account keeps its id and role in the row, with no name.
  const actorIds = [...new Set(page.map((row) => row.actorId).filter(Boolean).map(String))];
  const names = new Map((await User.find({ _id: mongoose.trusted({ $in: actorIds }) }).select('name').lean()).map((user) => [String(user._id), user.name]));
  const items = page.map((row) => ({
    id: String(row._id),
    at: row.at.toISOString(),
    action: row.action,
    actor: row.actorId ? { id: String(row.actorId), name: names.get(String(row.actorId)) ?? null, role: row.actorRole } : null,
    target: row.target?.type ? { type: row.target.type, id: row.target.id } : null,
    changes: row.changes ?? null,
    ip: row.ip,
    userAgent: row.userAgent,
  }));
  return { items, nextCursor: rows.length > limit ? String(page.at(-1)._id) : null };
}

module.exports = { recordAudit, requestContext, listAuditLogs };
