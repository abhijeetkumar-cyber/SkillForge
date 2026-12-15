/**
 * Notifications (Phase 8, plan Sections 3 and 4).
 *
 *   notify()                              saves a notification and sends its email (after a commit)
 *   GET  /notifications?status&cursor     listNotifications   my notifications, newest first, in pages
 *   GET  /notifications/unread-count      unreadCount
 *   POST /notifications/:id/read          markRead            (another person's notification: 404)
 *   POST /notifications/read-all          markAllRead
 *
 * Every training email goes through notify(), so the email and the notification never disagree.
 * Call notify() AFTER the database change is committed, and do not wait for it in a request:
 * an email failure is saved on the notification and logged, and it never undoes the change.
 * A deactivated account gets no email (the row is still saved, with email status "skipped").
 */

const mongoose = require('mongoose');
const { Notification } = require('../models');
const { USER_STATUS, NOTIFICATION_EMAIL_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { logger } = require('../utils/logger');
const { sendEmail } = require('./email/email.service');
const { idOf, iso } = require('./presenters');

const PAGE_SIZE = 20;

/** One notification as the API sends it. */
function toPublicNotification(row) {
  return { id: idOf(row), type: row.type, title: row.title, body: row.body, link: row.link, readAt: iso(row.readAt), createdAt: iso(row.createdAt) };
}

/**
 * Saves a notification for `user` and sends its email.
 *   user:  a User (needs _id, email, name, status)
 *   email: { template, data } or null (no email)
 *   key:   a unique key for reminders; when a notification with this key exists, nothing happens
 * Returns the saved row, or null when the key was already used.
 */
async function notify({ user, type, title, body = '', link = null, key = null, email = null }) {
  let row;
  try {
    row = await Notification.create({ userId: user._id, type, title: title.slice(0, 200), body: body.slice(0, 1000), link, key });
  } catch (error) {
    // E11000: the same reminder was saved before (or by a job running at the same moment).
    if (error.code === 11000) return null;
    throw error;
  }
  if (!email || user.status !== USER_STATUS.ACTIVE) return row;
  try {
    await sendEmail({ to: { email: user.email, name: user.name }, template: email.template, data: { name: user.name, ...email.data } });
    row.email = { status: NOTIFICATION_EMAIL_STATUS.SENT, error: null };
  } catch (error) {
    // The message never holds the API key (email.service.js); it is cut to the field's limit.
    row.email = { status: NOTIFICATION_EMAIL_STATUS.FAILED, error: String(error.message).slice(0, 300) };
    logger.warn({ err: { message: error.message }, template: email.template, userId: String(user._id) }, 'Notification email failed');
  }
  await Notification.updateOne({ _id: row._id }, { $set: { email: row.email } });
  return row;
}

/** notify() without waiting, for request handlers: a failure is logged, never thrown. */
function notifyLater(options) {
  notify(options).catch((error) => logger.warn({ err: { message: error.message }, type: options.type }, 'Notification failed'));
}

/**
 * GET /notifications?status=unread|all&cursor=<id>&limit=
 * 200: { items: [notification], unreadCount, nextCursor }
 * The cursor is the id of the last item of the page before (ids grow with time).
 */
async function listNotifications(viewer, { status = 'all', cursor = '', limit = PAGE_SIZE } = {}) {
  const filter = { userId: viewer._id };
  if (status === 'unread') filter.readAt = null;
  if (cursor) filter._id = mongoose.trusted({ $lt: new mongoose.Types.ObjectId(cursor) });
  const [rows, unread] = await Promise.all([Notification.find(filter).sort({ _id: -1 }).limit(limit + 1).lean(), unreadCountOf(viewer)]);
  const page = rows.slice(0, limit);
  return { items: page.map(toPublicNotification), unreadCount: unread, nextCursor: rows.length > limit ? idOf(page[page.length - 1]) : null };
}

const unreadCountOf = (viewer) => Notification.countDocuments({ userId: viewer._id, readAt: null });

/** GET /notifications/unread-count → { count } */
async function unreadCount(viewer) {
  return { count: await unreadCountOf(viewer) };
}

/** POST /notifications/:id/read → the notification. 404 NOTIFICATION_NOT_FOUND (also another person's). */
async function markRead(viewer, id) {
  const notFound = new ApiError({ status: 404, code: 'NOTIFICATION_NOT_FOUND', message: 'This notification does not exist.' });
  if (!mongoose.isValidObjectId(id)) throw notFound;
  // Only the first read sets the date; reading again changes nothing.
  await Notification.updateOne({ _id: id, userId: viewer._id, readAt: null }, { $set: { readAt: new Date() } });
  const row = await Notification.findOne({ _id: id, userId: viewer._id }).lean();
  if (!row) throw notFound;
  return toPublicNotification(row);
}

/** POST /notifications/read-all → { updated } */
async function markAllRead(viewer) {
  const result = await Notification.updateMany({ userId: viewer._id, readAt: null }, { $set: { readAt: new Date() } });
  return { updated: result.modifiedCount };
}

module.exports = { notify, notifyLater, listNotifications, unreadCount, markRead, markAllRead, toPublicNotification };
