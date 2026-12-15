/**
 * Counter: numbers that must never repeat, such as the next employee id.
 *
 * Why not "find the highest number and add 1" like the mock? Two invites
 * accepted at the same moment would both read the same highest number and get
 * the same id. MongoDB's $inc on one document is ATOMIC: each caller gets a
 * different number, even at the same moment.
 */

const { Schema, model } = require('mongoose');

const counterSchema = new Schema(
  {
    // The counter's name, for example 'employeeId'.
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  { versionKey: false },
);

/** Adds 1 to the counter `name` and returns the new value. Starts at `start + 1`. */
counterSchema.statics.next = async function next(name, start = 0) {
  // The first call creates the counter at `start`, then the $inc makes it start + 1.
  await this.updateOne({ _id: name }, { $setOnInsert: { seq: start } }, { upsert: true });
  const counter = await this.findOneAndUpdate({ _id: name }, { $inc: { seq: 1 } }, { returnDocument: 'after' });
  return counter.seq;
};

/**
 * The next employee id, like "SF-1011". The demo ids end at SF-1010 and a new
 * company starts at SF-1001, as in the frontend (data/users.js).
 */
counterSchema.statics.nextEmployeeId = async function nextEmployeeId() {
  // An admin can type an employee id by hand (PATCH /admin/users/:id, Phase 3).
  // If someone already has the next number, skip it, so an accept never fails
  // on the unique employeeId index. The User model is looked up by name here,
  // because User.js does not need to know about counters.
  const User = this.db.model('User');
  for (;;) {
    const employeeId = `SF-${await this.next('employeeId', 1000)}`;
    if (!(await User.exists({ employeeId }))) return employeeId;
  }
};

module.exports = model('Counter', counterSchema);
