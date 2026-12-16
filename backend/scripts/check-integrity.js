/**
 * Checks the data for broken links between records (security audit 2026-12-15). READ-ONLY:
 * it never changes, adds or deletes anything, so it is safe on any database.
 *
 *   npm run check-integrity            → a report of every problem found (exit code 1 when there is one)
 *
 * What it checks:
 *   1. References: every id field that points to another record (a user, a course, a file ...)
 *      points to a record that exists.
 *   2. Roles: a user's managerId is a manager, a trainerId is a trainer, only trainees have a
 *      trainer, every trainee has a manager.
 *   3. Trainer history: each trainee with a trainer has exactly one current TrainerAssignment row,
 *      for the same trainer; nobody else has a current row.
 *   4. Training: enrollments, quiz tries, hand-ins and certificates belong to trainees; each
 *      certificate's enrollment is complete and belongs to the same person and course.
 *   5. Active people: trainees whose manager or trainer is deactivated (the work goes nowhere).
 *
 * How to read the report: each line names the collection, the rule and up to 5 example ids.
 * Nothing is fixed here on purpose. Decide each fix (for example "choose a new manager") in the
 * app or with an approved migration (docs/plans/2026-12-15-security-audit.md, section E).
 */

const mongoose = require('mongoose');
const models = require('../src/models');
const { ROLES, USER_STATUS } = require('../src/models/enums');

const { User, TrainerAssignment, Enrollment, Certificate, QuizAttempt, Submission } = models;

// Every reference: model, field (a path; arrays are fine), the model it points to, and whether a
// null value is allowed (the schema's default: null). Kept in one list so a new model adds a line.
const REFERENCES = [
  ['User', 'departmentId', 'Department'],
  ['User', 'managerId', 'User'],
  ['User', 'trainerId', 'User'],
  ['Session', 'userId', 'User'],
  ['PasswordReset', 'userId', 'User'],
  ['Invitation', 'departmentId', 'Department'],
  ['Invitation', 'invitedById', 'User'],
  ['Invitation', 'managerId', 'User'],
  ['Invitation', 'trainerId', 'User'],
  ['Invitation', 'acceptedUserId', 'User'],
  ['TrainerAssignment', 'traineeId', 'User'],
  ['TrainerAssignment', 'trainerId', 'User'],
  ['TrainerAssignment', 'assignedById', 'User'],
  ['TrainerAssignment', 'endedById', 'User'],
  ['Group', 'ownerId', 'User'],
  ['Group', 'memberIds', 'User'],
  ['Course', 'trainerId', 'User'],
  ['Course', 'createdById', 'User'],
  ['Course', 'lastPublishedById', 'User'],
  ['Course', 'thumbnailFileId', 'File'],
  ['CourseDraft', 'courseId', 'Course'],
  ['CourseDraft', 'updatedById', 'User'],
  ['Module', 'courseId', 'Course'],
  ['Activity', 'courseId', 'Course'],
  ['Activity', 'moduleId', 'Module'],
  ['Activity', 'videoFileId', 'File'],
  ['File', 'uploadedById', 'User'],
  ['Resource', 'uploadedById', 'User'],
  ['Resource', 'departmentIds', 'Department'],
  ['Resource', 'fileId', 'File'],
  ['TraineeResource', 'traineeId', 'User'],
  ['TraineeResource', 'addedById', 'User'],
  ['TraineeResource', 'fileId', 'File'],
  ['Enrollment', 'userId', 'User'],
  ['Enrollment', 'courseId', 'Course'],
  ['Enrollment', 'assignedById', 'User'],
  ['Enrollment', 'groupId', 'Group'],
  ['LearningPath', 'traineeId', 'User'],
  ['LearningPath', 'entries.courseId', 'Course'],
  ['ActivityProgress', 'userId', 'User'],
  ['ActivityProgress', 'courseId', 'Course'],
  ['ActivityProgress', 'activityId', 'Activity'],
  ['QuizAttempt', 'userId', 'User'],
  ['QuizAttempt', 'courseId', 'Course'],
  ['QuizAttempt', 'activityId', 'Activity'],
  ['AttemptGrant', 'userId', 'User'],
  ['AttemptGrant', 'courseId', 'Course'],
  ['AttemptGrant', 'grantedById', 'User'],
  ['Submission', 'userId', 'User'],
  ['Submission', 'courseId', 'Course'],
  ['Submission', 'reviewedById', 'User'],
  ['Submission', 'fileId', 'File'],
  ['Certificate', 'userId', 'User'],
  ['Certificate', 'courseId', 'Course'],
  ['Certificate', 'enrollmentId', 'Enrollment'],
  ['Notification', 'userId', 'User'],
];

const EXAMPLES = 5;

/**
 * The ids in `model.field` that point to nothing. One aggregate per reference ($lookup on the
 * target's _id index), so the database does the work. Returns { count, examples } of the source _ids.
 * Note: the activityId of a quiz try or progress row of a course that was edited later can point
 * to an activity that the publish removed; that is history, and it is reported as a warning.
 */
async function brokenReferences(modelName, field, targetName) {
  const source = mongoose.model(modelName).collection;
  const target = mongoose.model(targetName).collection.collectionName;
  const arrayPath = field.includes('.') ? field.split('.')[0] : null;
  const pipeline = [
    ...(arrayPath ? [{ $unwind: `$${arrayPath}` }] : []),
    { $match: { [field]: { $type: 'objectId' } } },
    { $lookup: { from: target, localField: field, foreignField: '_id', as: 'found', pipeline: [{ $project: { _id: 1 } }] } },
    { $match: { found: { $size: 0 } } },
    { $group: { _id: null, count: { $sum: 1 }, examples: { $addToSet: '$_id' } } },
    { $project: { count: 1, examples: { $slice: ['$examples', EXAMPLES] } } },
  ];
  const [row] = await source.aggregate(pipeline).toArray();
  return row ? { count: row.count, examples: row.examples.map(String) } : null;
}

/** Adds a problem when `ids` is not empty. */
function report(problems, { collection, rule, ids, level = 'error' }) {
  if (ids.length === 0) return;
  problems.push({ level, collection, rule, count: ids.length, examples: ids.slice(0, EXAMPLES).map(String) });
}

/** Runs every check. Returns { problems: [{ level, collection, rule, count, examples }] }. Read-only. */
async function checkIntegrity() {
  const problems = [];

  // 1. References.
  const historyRefs = new Set(['ActivityProgress.activityId', 'QuizAttempt.activityId', 'AttemptGrant.activityId']);
  for (const [modelName, field, targetName] of REFERENCES) {
    const broken = await brokenReferences(modelName, field, targetName);
    if (!broken) continue;
    problems.push({
      level: historyRefs.has(`${modelName}.${field}`) ? 'warning' : 'error',
      collection: modelName,
      rule: `${field} points to a ${targetName} that does not exist`,
      count: broken.count,
      examples: broken.examples,
    });
  }

  // 2. Roles of the people a user points to.
  const people = await User.find({}).select('role status managerId trainerId').lean();
  const byId = new Map(people.map((person) => [String(person._id), person]));
  const roleOf = (id) => (id ? byId.get(String(id))?.role : undefined);
  report(problems, { collection: 'User', rule: 'managerId is not a manager', ids: people.filter((p) => p.managerId && byId.has(String(p.managerId)) && roleOf(p.managerId) !== ROLES.MANAGER).map((p) => p._id) });
  report(problems, { collection: 'User', rule: 'trainerId is not a trainer', ids: people.filter((p) => p.trainerId && byId.has(String(p.trainerId)) && roleOf(p.trainerId) !== ROLES.TRAINER).map((p) => p._id) });
  report(problems, { collection: 'User', rule: 'a person who is not a trainee has a trainer', ids: people.filter((p) => p.trainerId && p.role !== ROLES.EMPLOYEE).map((p) => p._id) });
  report(problems, { collection: 'User', rule: 'a trainee has no manager', ids: people.filter((p) => p.role === ROLES.EMPLOYEE && !p.managerId).map((p) => p._id) });

  // 5. Active trainees whose manager or trainer is deactivated.
  const inactive = (id) => id && byId.get(String(id))?.status === USER_STATUS.DEACTIVATED;
  const activeTrainees = people.filter((p) => p.role === ROLES.EMPLOYEE && p.status === USER_STATUS.ACTIVE);
  report(problems, { level: 'warning', collection: 'User', rule: 'an active trainee has a deactivated manager', ids: activeTrainees.filter((p) => inactive(p.managerId)).map((p) => p._id) });
  report(problems, { level: 'warning', collection: 'User', rule: 'an active trainee has a deactivated trainer', ids: activeTrainees.filter((p) => inactive(p.trainerId)).map((p) => p._id) });

  // 3. The current trainer row matches user.trainerId.
  const current = await TrainerAssignment.find({ isCurrent: true }).select('traineeId trainerId').lean();
  const currentByTrainee = new Map();
  for (const row of current) currentByTrainee.set(String(row.traineeId), [...(currentByTrainee.get(String(row.traineeId)) ?? []), row]);
  report(problems, { collection: 'TrainerAssignment', rule: 'a trainee has more than one current trainer row', ids: [...currentByTrainee].filter(([, rows]) => rows.length > 1).map(([id]) => id) });
  report(problems, {
    collection: 'User',
    rule: 'trainerId and the current TrainerAssignment row do not match',
    ids: people
      .filter((p) => p.role === ROLES.EMPLOYEE)
      .filter((p) => {
        const rows = currentByTrainee.get(String(p._id)) ?? [];
        if (!p.trainerId) return rows.length > 0;
        return rows.length !== 1 || String(rows[0].trainerId) !== String(p.trainerId);
      })
      .map((p) => p._id),
  });

  // 4. Training records belong to trainees.
  const notTrainee = (rows) => rows.filter((row) => byId.has(String(row.userId)) && roleOf(row.userId) !== ROLES.EMPLOYEE).map((row) => row._id);
  for (const [name, model] of [['Enrollment', Enrollment], ['QuizAttempt', QuizAttempt], ['Submission', Submission], ['Certificate', Certificate]]) {
    const rows = await model.find({}).select('userId').lean();
    report(problems, { level: 'warning', collection: name, rule: 'belongs to a person who is not a trainee (now)', ids: notTrainee(rows) });
  }

  // Certificates: a complete enrollment of the same person and course.
  const certificates = await Certificate.find({}).select('enrollmentId userId courseId').lean();
  const enrollments = new Map(
    (await Enrollment.find({ _id: mongoose.trusted({ $in: certificates.map((row) => row.enrollmentId) }) }).select('userId courseId completedAt').lean()).map((row) => [String(row._id), row]),
  );
  report(problems, {
    collection: 'Certificate',
    rule: 'the enrollment is not complete, or is for another person or course',
    ids: certificates
      .filter((row) => {
        const enrollment = enrollments.get(String(row.enrollmentId));
        return enrollment && (!enrollment.completedAt || String(enrollment.userId) !== String(row.userId) || String(enrollment.courseId) !== String(row.courseId));
      })
      .map((row) => row._id),
  });

  return { problems };
}

/** The report as text lines. */
function formatReport({ problems }) {
  if (problems.length === 0) return ['No problems found.'];
  return problems.map((problem) => `${problem.level.toUpperCase()}  ${problem.collection}: ${problem.rule} (${problem.count}). Examples: ${problem.examples.join(', ')}`);
}

async function main() {
  const { env } = require('../src/config/env');
  const { connectDb, disconnectDb } = require('../src/config/db');
  try {
    const { host, name } = await connectDb(env.MONGODB_URI);
    console.log(`Checking ${host} / ${name} (read-only)`);
    const result = await checkIntegrity();
    formatReport(result).forEach((line) => console.log(line));
    process.exitCode = result.problems.some((problem) => problem.level === 'error') ? 1 : 0;
  } finally {
    await disconnectDb();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Integrity check failed: ' + error.message);
    process.exit(1);
  });
}

module.exports = { checkIntegrity, formatReport, REFERENCES };
