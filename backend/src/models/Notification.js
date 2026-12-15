/**
 * Notification: a message for one person (Phase 8, plan Section 3).
 *
 * Each email about training also makes a notification row: a course was assigned, a trainer
 * was chosen, work was reviewed, a course is due soon or overdue. Decision D7 (assumed until the
 * learner decides): the API keeps and serves notifications, but the interface has no bell yet.
 *
 * `key` stops duplicates: a daily job may run many times, but "course X is due soon" for one due
 * date is saved (and emailed) once. MongoDB deletes a notification 180 days after it was made.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { NOTIFICATION_TYPES, NOTIFICATION_EMAIL_STATUS, NOTIFICATION_TTL_DAYS } = require('./enums');

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: Object.values(NOTIFICATION_TYPES), required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, default: '', maxlength: 1000 },
    // A page of the app, like /courses/<id> (never a full address: the app adds its own origin).
    link: { type: String, default: null, maxlength: 300 },
    // Set when a job made it, so the same reminder is never saved twice.
    key: { type: String, default: null, maxlength: 200 },
    readAt: { type: Date, default: null },
    email: {
      status: { type: String, enum: Object.values(NOTIFICATION_EMAIL_STATUS), default: NOTIFICATION_EMAIL_STATUS.SKIPPED },
      error: { type: String, default: null, maxlength: 300 },
    },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, createdAt: -1 }); // my notifications, newest first
notificationSchema.index({ userId: 1, readAt: 1 }); // the unread count
notificationSchema.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: NOTIFICATION_TTL_DAYS * 24 * 60 * 60 });

notificationSchema.plugin(toJSON);

module.exports = model('Notification', notificationSchema);
