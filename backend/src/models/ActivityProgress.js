/**
 * ActivityProgress: what one trainee did with one activity (Phase 7). The mock kept this
 * in three localStorage tables (activityStarts, videoOpens, activityCompletions in
 * client/src/services/activityProgressStore.js); here it is one row per trainee and activity.
 *
 *   startedAt      the first "open" of the activity: the server's timer for the reading check
 *   videoOpenedAt  the first start of a video link (YouTube, Vimeo or another site)
 *   watchedSeconds the seconds of an uploaded video the SERVER counted from heartbeats
 *   lastBeatAt     the time of the newest heartbeat (the next beat adds the time since then)
 *   completedAt    set when the server accepted the evidence; null again when a trainer
 *                  returns handed-in work (the activity is the trainee's current one again)
 *   score, xp      the quiz score (null for other types) and the XP the completion gave
 *   submissionId   the hand-in behind the completion (work a trainer reviews), or null
 *
 * The browser never writes these fields directly: only the learning rules of
 * services/courseLearning.service.js do, after their checks.
 */

const { Schema, model } = require('mongoose');
const { toJSON } = require('./plugins/toJSON');

const progressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
    startedAt: { type: Date, default: null },
    videoOpenedAt: { type: Date, default: null },
    watchedSeconds: { type: Number, min: 0, default: 0 },
    lastBeatAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    score: { type: Number, min: 0, max: 100, default: null },
    xp: { type: Number, min: 0, default: 0 },
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', default: null },
  },
  { timestamps: true, collection: 'progress' },
);

progressSchema.index({ userId: 1, activityId: 1 }, { unique: true }); // one row per trainee and activity
progressSchema.index({ userId: 1, courseId: 1 }); // a trainee's progress in a course
progressSchema.index({ activityId: 1, completedAt: 1 }); // "trainees completed this activity" (the builder's delete rule)

progressSchema.plugin(toJSON);

module.exports = model('ActivityProgress', progressSchema);
