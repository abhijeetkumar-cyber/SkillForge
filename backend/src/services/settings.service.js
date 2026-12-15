/**
 * The company settings (Phase 3): the mock's client/src/services/settingsService.js.
 *
 *   GET   /settings   admins
 *   PATCH /settings   admins
 *
 * Other services read the values with Settings.getSettings() (models/Settings.js),
 * for example the invite link's lifetime in invite.service.js.
 */

const { Settings, User } = require('../models');
const { recordAudit } = require('./audit.service');
const { iso, nameRef } = require('./presenters');

/** The settings as the API sends them: the values, and who changed them last. */
async function presentSettings(settings) {
  const person = settings.updatedById ? await User.findById(settings.updatedById).select('name') : null;
  return {
    inviteValidDays: settings.inviteValidDays,
    fallingBehindIdleDays: settings.fallingBehindIdleDays,
    // Never saved by anyone yet: no date and no person (the defaults apply).
    updatedAt: settings.updatedById ? iso(settings.updatedAt) : null,
    updatedBy: nameRef(person),
  };
}

/** GET /settings → { inviteValidDays, fallingBehindIdleDays, updatedAt, updatedBy } */
async function getSettings() {
  return presentSettings(await Settings.getSettings());
}

/** PATCH /settings  Body: { inviteValidDays, fallingBehindIdleDays } → the new settings */
async function updateSettings(viewer, values, { ctx }) {
  const settings = await Settings.getSettings();
  const before = { inviteValidDays: settings.inviteValidDays, fallingBehindIdleDays: settings.fallingBehindIdleDays };
  settings.set({ ...values, updatedById: viewer._id });
  await settings.save();
  await recordAudit({ actor: viewer, action: 'settings.update', target: { type: 'settings', id: settings._id }, changes: { from: before, to: values }, ctx });
  return presentSettings(settings);
}

module.exports = { getSettings, updateSettings };
