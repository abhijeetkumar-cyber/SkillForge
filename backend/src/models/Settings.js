/**
 * Settings: the company's settings. There is exactly ONE settings document
 * (one company, ADR-011), with the fixed id 'company'.
 *
 * The same two settings as the frontend (client/src/data/settings.js):
 *   inviteValidDays        how long a new invite link works (1–30, default 7)
 *   fallingBehindIdleDays  days without activity before a trainee "falls behind" (3–60, default 14)
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const SETTINGS_ID = 'company';

const settingsSchema = new Schema(
  {
    // A fixed string id instead of an ObjectId: there is only one document.
    _id: { type: String, default: SETTINGS_ID },
    inviteValidDays: { type: Number, min: 1, max: 30, default: 7 },
    fallingBehindIdleDays: { type: Number, min: 3, max: 60, default: 14 },
    updatedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

/**
 * Returns the settings, creating the document with the defaults the first time.
 * A STATIC is a function on the model itself: Settings.getSettings().
 * findOneAndUpdate with upsert is atomic, so two requests at the same moment
 * never create two documents.
 */
settingsSchema.statics.getSettings = async function getSettings() {
  return this.findOneAndUpdate(
    { _id: SETTINGS_ID },
    // $setOnInsert only writes when the document is new; existing values stay.
    { $setOnInsert: { _id: SETTINGS_ID } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
};

settingsSchema.plugin(toJSON);

module.exports = model('Settings', settingsSchema);
module.exports.SETTINGS_ID = SETTINGS_ID;
