/**
 * Trainer assignment and its history (Phase 3).
 *
 *   PATCH /users/:userId/trainer          the trainee's manager, or an admin, chooses the trainer
 *   GET   /users/:userId/trainer-history  staff who can see the trainee read every past trainer
 *
 * Two places hold the trainer:
 *   user.trainerId       the CURRENT trainer (fast to read; every list uses it)
 *   TrainerAssignment    one row per assignment, with the dates: the HISTORY
 * changeTrainer() changes both in the same transaction, so they always agree.
 *
 * Emails (Phase 6, decision): when a staff member chooses a NEW trainer, the trainer gets
 * "New trainee" (with the note) and the trainee gets "Your trainer is now ...", after the commit.
 */

const mongoose = require('mongoose');
const { User, TrainerAssignment } = require('../models');
const { ROLES, USER_STATUS } = require('../models/enums');
const { ApiError } = require('../utils/ApiError');
const { sameId, canAssignTrainer, findVisibleUser } = require('./access.service');
const { recordAudit } = require('./audit.service');
const { notifyLater } = require('./notification.service');
const { NOTIFICATION_TYPES } = require('../models/enums');
const { idOf, iso, nameRef } = require('./presenters');

const invalidTrainer = (field = 'trainerId') =>
  new ApiError({ status: 422, code: 'VALIDATION_ERROR', message: 'Choose a trainer from the list.', field });

/** The active trainer with this id, or 422 on `field`. */
async function requireActiveTrainer(trainerId, field = 'trainerId', message) {
  const trainer = mongoose.isValidObjectId(trainerId) ? await User.findById(trainerId).select('name role status') : null;
  if (!trainer || trainer.role !== ROLES.TRAINER || trainer.status !== USER_STATUS.ACTIVE) {
    throw message ? new ApiError({ status: 422, code: 'VALIDATION_ERROR', message, field }) : invalidTrainer(field);
  }
  return trainer;
}

/**
 * Sets the trainee's trainer (or none, with trainerId null) and keeps the history.
 * Call it INSIDE mongoose.connection.transaction(): every query here joins that
 * transaction by itself (transactionAsyncLocalStorage in config/db.js).
 *
 *   same trainer   the current row gets the new instruction (the mock overwrites the note too)
 *   new trainer    the current row ends (endedAt, isCurrent false) and a new row starts
 *   no trainer     the current row ends
 *
 * Returns the trainer before the change (its id), or null.
 */
async function changeTrainer({ trainee, trainerId, actor, instruction = '', now = new Date() }) {
  const previousTrainerId = trainee.trainerId ?? null;
  const current = await TrainerAssignment.findOne({ traineeId: trainee._id, isCurrent: true });

  if (trainerId && current && sameId(current.trainerId, trainerId)) {
    current.instruction = instruction;
    current.assignedById = actor._id;
    current.assignedAt = now;
    await current.save();
  } else {
    if (current) {
      current.isCurrent = false;
      current.endedAt = now;
      current.endedById = actor._id;
      await current.save();
    }
    if (trainerId) {
      await TrainerAssignment.create({ traineeId: trainee._id, trainerId, assignedById: actor._id, instruction, assignedAt: now });
    }
  }

  await User.updateOne({ _id: trainee._id }, { $set: { trainerId: trainerId ?? null } });
  trainee.trainerId = trainerId ?? null;
  return previousTrainerId;
}

/**
 * Tells the new trainer and the trainee about the change (after the commit). Deactivated
 * accounts get no email; a failed email is logged and never undoes the change.
 */
async function notifyTrainerChange({ trainee, trainerId, actor, instruction = '' }) {
  const trainer = trainerId ? await User.findById(trainerId).select('name email status') : null;
  if (!trainer) return;
  // Each person gets the email and a notification (Phase 8); a failure is logged and saved, never thrown.
  if (trainer.status === USER_STATUS.ACTIVE) {
    notifyLater({
      user: trainer,
      type: NOTIFICATION_TYPES.TRAINEE_ASSIGNED,
      title: `New trainee: ${trainee.name}`,
      body: `${actor.name} made you the trainer of ${trainee.name}.${instruction ? ` Note: ${instruction}` : ''}`,
      link: `/workspace/trainees/${trainee._id}`,
      email: { template: 'traineeAssigned', data: { traineeId: String(trainee._id), traineeName: trainee.name, assignerName: actor.name, instruction } },
    });
  }
  if (trainee.status === USER_STATUS.ACTIVE) {
    notifyLater({
      user: trainee,
      type: NOTIFICATION_TYPES.TRAINER_ASSIGNED,
      title: `Your trainer is now ${trainer.name}`,
      body: `${actor.name} chose ${trainer.name} as your trainer.`,
      link: '/dashboard',
      email: { template: 'trainerAssigned', data: { trainerName: trainer.name, assignerName: actor.name } },
    });
  }
}

/**
 * PATCH /users/:userId/trainer  Body: { trainerId, instruction }
 * 200: { id, trainer: { id, name }, instruction, assignedAt, previousTrainer: { id, name } | null }
 */
async function assignTrainer(viewer, userId, { trainerId, instruction }, { ctx }) {
  // 404 when the person does not exist or the viewer may not see them.
  const person = await findVisibleUser(viewer, userId);
  if (!canAssignTrainer(viewer, person)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', message: 'You can choose a trainer only for active trainees you manage.' });
  }
  const trainer = await requireActiveTrainer(trainerId);
  const now = new Date();

  let previousTrainerId;
  await mongoose.connection.transaction(async () => {
    previousTrainerId = await changeTrainer({ trainee: person, trainerId: trainer._id, actor: viewer, instruction, now });
  });

  const previous = previousTrainerId && !sameId(previousTrainerId, trainer._id) ? await User.findById(previousTrainerId).select('name') : null;
  // Only a NEW trainer is told (a new note for the same trainer is not a new assignment).
  if (!sameId(previousTrainerId, trainer._id)) await notifyTrainerChange({ trainee: person, trainerId: trainer._id, actor: viewer, instruction });
  await recordAudit({
    actor: viewer,
    action: 'user.trainer.assign',
    target: { type: 'user', id: person._id },
    changes: { trainerId: { from: idOf(previousTrainerId), to: idOf(trainer._id) } },
    ctx,
  });

  return { id: idOf(person), trainer: nameRef(trainer), instruction, assignedAt: iso(now), previousTrainer: nameRef(previous) };
}

/**
 * GET /users/:userId/trainer-history (new endpoint, plan Section 4)
 * 200: { items: [{ id, trainer, assignedBy, instruction, assignedAt, endedAt, endedBy, isCurrent }], total }
 * Newest first. Staff only (the route checks the role): the instruction is a note for the trainer.
 */
async function getTrainerHistory(viewer, userId) {
  const person = await findVisibleUser(viewer, userId);
  const rows = await TrainerAssignment.find({ traineeId: person._id })
    .sort({ assignedAt: -1, _id: -1 })
    .populate([
      { path: 'trainerId', select: 'name' },
      { path: 'assignedById', select: 'name' },
      { path: 'endedById', select: 'name' },
    ]);
  const items = rows.map((row) => ({
    id: idOf(row),
    trainer: nameRef(row.trainerId),
    assignedBy: nameRef(row.assignedById),
    instruction: row.instruction,
    assignedAt: iso(row.assignedAt),
    endedAt: iso(row.endedAt),
    endedBy: nameRef(row.endedById),
    isCurrent: row.isCurrent,
  }));
  return { items, total: items.length };
}

module.exports = { changeTrainer, requireActiveTrainer, assignTrainer, getTrainerHistory, notifyTrainerChange };
