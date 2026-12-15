/**
 * Every model in one place: const { User, Course } = require('../models').
 *
 * Requiring this file also REGISTERS every model with Mongoose, so code that
 * needs them all (the index sync below, the seed script, tests) gets them all.
 */

const mongoose = require('mongoose');

const models = {
  User: require('./User'),
  Session: require('./Session'),
  Invitation: require('./Invitation'),
  PasswordReset: require('./PasswordReset'),
  Department: require('./Department'),
  Settings: require('./Settings'),
  Counter: require('./Counter'),
  TrainerAssignment: require('./TrainerAssignment'),
  Group: require('./Group'),
  AuditLog: require('./AuditLog'),
  Course: require('./Course'),
  CourseDraft: require('./CourseDraft'),
  Module: require('./Module'),
  Activity: require('./Activity'),
  File: require('./File'),
  Resource: require('./Resource'),
  TraineeResource: require('./TraineeResource'),
  Enrollment: require('./Enrollment'),
  LearningPath: require('./LearningPath'),
  ActivityProgress: require('./ActivityProgress'),
  QuizAttempt: require('./QuizAttempt'),
  AttemptGrant: require('./AttemptGrant'),
  Submission: require('./Submission'),
  Certificate: require('./Certificate'),
  Notification: require('./Notification'),
};

/**
 * Makes sure every collection exists with exactly the indexes the models
 * describe. syncIndexes() adds missing indexes and removes old ones that are
 * no longer in a model. The server calls it at start-up; tests call it so the
 * unique rules work before the first test.
 * Collections are created first, because a transaction cannot create one.
 */
async function syncAllIndexes() {
  for (const model of Object.values(mongoose.models)) {
    await model.createCollection();
    await model.syncIndexes();
  }
}

module.exports = { ...models, syncAllIndexes };
