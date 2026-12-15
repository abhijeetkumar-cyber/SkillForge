/**
 * Department: a part of the company (Engineering, Sales ...). Every user and
 * every invitation belongs to one. Managed by admins (Phase 3).
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const departmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200, default: '' },
  },
  { timestamps: true },
);

// Names are unique without regard to capitals: "Sales" and "sales" cannot both exist.
// A "collation" tells MongoDB how to compare text; strength 2 ignores case.
departmentSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

departmentSchema.plugin(toJSON);

module.exports = model('Department', departmentSchema);
