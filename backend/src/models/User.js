/**
 * User: one person who can log in to SkillForge.
 *
 * A user is created ONLY when someone accepts an invitation (Phase 2) or by the
 * create-admin script. There is no sign-up (ADR-011).
 *
 * Relationships (references to other documents by their id):
 *   departmentId → Department
 *   managerId    → User (the person's manager; required for trainees; trainers
 *                  can have one too: a manager's "team" is everyone whose
 *                  managerId is that manager)
 *   trainerId    → User (the trainee's current trainer; history is in TrainerAssignment)
 *
 * What a MODEL does: it describes one MongoDB collection ("users"): the fields,
 * their types, the rules every saved document must follow, and the indexes.
 * Rules about who may do what live in the services, not here.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');
const { ROLES, USER_STATUS } = require('./enums');

// A simple email check. The validators (Phase 2) check emails more strictly on input.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },

    // Always stored in lower case, so "Ana@Example.com" and "ana@example.com" are the same account.
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, match: EMAIL_PATTERN },

    // The bcrypt hash of the password, never the password itself.
    // select: false → queries leave it out unless they ask for it with .select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },

    role: { type: String, required: true, enum: Object.values(ROLES) },
    status: { type: String, enum: Object.values(USER_STATUS), default: USER_STATUS.ACTIVE },

    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    jobTitle: { type: String, required: true, trim: true, maxlength: 80 },

    // The HR staff number, like "SF-1011" (the same format as the frontend: 2–4 letters, a dash, 3–6 digits).
    employeeId: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{2,4}-\d{3,6}$/ },

    managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    trainerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },

    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null },
    deactivatedAt: { type: Date, default: null },
  },
  // timestamps: Mongoose adds and updates createdAt and updatedAt by itself.
  { timestamps: true },
);

// A trainee must have a manager (the same rule as the invite and edit-user forms).
userSchema.path('managerId').validate(function managerForTrainees(value) {
  return this.role !== ROLES.EMPLOYEE || value != null;
}, 'A trainee needs a manager.');

// Only trainees have a trainer.
userSchema.path('trainerId').validate(function trainerOnlyForTrainees(value) {
  return value == null || this.role === ROLES.EMPLOYEE;
}, 'Only a trainee can have a trainer.');

// INDEXES make lookups fast, and "unique" indexes stop duplicates at the database level.
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ employeeId: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 }); // people lists filtered by role and status
userSchema.index({ managerId: 1 }); // a manager's team
userSchema.index({ trainerId: 1 }); // a trainer's trainees
userSchema.index({ departmentId: 1 }); // filters by department

// The password hash is never part of the JSON, even if a query selected it.
userSchema.plugin(toJSON, { hidden: ['passwordHash'] });

module.exports = model('User', userSchema);
