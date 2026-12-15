/**
 * A Mongoose plugin that shapes how every document looks as JSON (what the
 * API sends to the browser).
 *
 * MongoDB names the id `_id` and Mongoose adds a version counter `__v`. The
 * frontend's mock data uses `id` and has no `__v`, so this plugin:
 *   - adds `id` (the ObjectId as a 24-character string),
 *   - removes `_id` and `__v`,
 *   - does the same inside sub-documents (for example the materials of an activity),
 *   - never outputs fields listed in `hidden` (for example passwordHash),
 *     even when a query selected them on purpose.
 *
 * A PLUGIN is a function that adds behaviour to a schema. Each model applies it
 * with schema.plugin(toJSON) or schema.plugin(toJSON, { hidden: [...] }).
 */

function toJSON(schema, { hidden = [] } = {}) {
  const transform = (doc, ret) => {
    // The ObjectId → its string form, under the name the frontend uses.
    if (ret._id !== undefined) {
      ret.id = String(ret._id);
      delete ret._id;
    }
    delete ret.__v;
    // Secret fields never leave the server.
    for (const field of hidden) delete ret[field];
    return ret;
  };

  // `virtuals: true` includes computed fields; `versionKey: false` drops __v.
  schema.set('toJSON', { virtuals: true, versionKey: false, transform });
  schema.set('toObject', { virtuals: true, versionKey: false, transform });
}

module.exports = { toJSON };
