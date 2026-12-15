/**
 * Module: one section of a live course ("chapter" in the mock tables,
 * "module" in the course builder and the API).
 *
 * Every course ends with one final module (isFinal: true, "Final assessment")
 * that holds the final quiz and the final assignment.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const moduleSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    // The position in the course, from 1.
    order: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    isFinal: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Two modules of one course never share a position.
moduleSchema.index({ courseId: 1, order: 1 }, { unique: true });
// At most one final module per course.
moduleSchema.index({ courseId: 1 }, { unique: true, partialFilterExpression: { isFinal: true }, name: 'one_final_module' });

moduleSchema.plugin(toJSON);

module.exports = model('Module', moduleSchema);
