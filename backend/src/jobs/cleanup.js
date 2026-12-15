/**
 * The clean-up jobs (Phase 8).
 *
 *   cleanUpUploads   an upload that was started but never completed (status "pending") is
 *                    deleted after ABANDONED_UPLOAD_HOURS hours (plan Section 6.2): the storage
 *                    object, if any, and the record (marked "deleted").
 *   cleanUpInvites   revoked invitations, and pending invitations past their end date, are
 *                    deleted OLD_INVITE_DAYS days later. Their links cannot work any more, and the
 *                    Invitations page stays short. Accepted invitations stay (they link to the account).
 */

const mongoose = require('mongoose');
const { File, Invitation } = require('../models');
const { FILE_STATUS, INVITE_STATUS, ABANDONED_UPLOAD_HOURS, OLD_INVITE_DAYS } = require('../models/enums');
const { releaseFiles } = require('../services/file.service');

const HOUR_MS = 60 * 60 * 1000;

/** Deletes unfinished uploads. Returns the number found. */
async function cleanUpUploads({ now = new Date(), logger } = {}) {
  const before = new Date(now.getTime() - ABANDONED_UPLOAD_HOURS * HOUR_MS);
  const files = await File.find({ status: FILE_STATUS.PENDING, createdAt: mongoose.trusted({ $lt: before }) }).select('_id').lean();
  // releaseFiles() checks again that nothing uses each file before it deletes it.
  await releaseFiles(files.map((file) => file._id), logger ? { logger } : undefined);
  return files.length;
}

/** Deletes old revoked and expired invitations. Returns the number deleted. */
async function cleanUpInvites({ now = new Date() } = {}) {
  const before = new Date(now.getTime() - OLD_INVITE_DAYS * 24 * HOUR_MS);
  const result = await Invitation.deleteMany(
    mongoose.trusted({
      $or: [
        { status: INVITE_STATUS.REVOKED, revokedAt: mongoose.trusted({ $lt: before }) },
        { status: INVITE_STATUS.PENDING, expiresAt: mongoose.trusted({ $lt: before }) },
      ],
    }),
  );
  return result.deletedCount;
}

module.exports = { cleanUpUploads, cleanUpInvites };
