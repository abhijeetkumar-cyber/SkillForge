/**
 * The course builder's files (Phase 5): videos, material files and thumbnails.
 * The course code calls only these four functions; the work is in file.service.js.
 * This file also says who may open a course file (the mock's two registerFileAccess
 * rules in courseBuilderService.js and courseLearningService.js):
 *   - a file in a live course: the course's trainer and admins; managers and trainers
 *     when the course is not a draft; the trainees who have the course (an enrollment);
 *     the picture of a course that is not a draft: every logged-in user (catalogue cards);
 *   - a file only in a draft: the course's trainer and admins.
 */

const { Course, CourseDraft, Activity } = require('../models');
const { ROLES, COURSE_STATUS } = require('../models/enums');
const fileService = require('./file.service');
const usage = require('./courseUsage.service');

// These lookups use the plain MongoDB driver (fileIdFilter): a Mongoose query on the base
// Activity model would drop the videoFileId condition (strictQuery) and match every activity.

/** The courses whose LIVE version uses the file, and the ones that show it as their picture. */
async function liveCoursesUsing(fileId) {
  const [pictures, activities] = await Promise.all([
    Course.collection.find(fileService.fileIdFilter(fileId, ['thumbnailFileId']), { projection: { trainerId: 1, status: 1 } }).toArray(),
    Activity.collection.find(fileService.fileIdFilter(fileId, ['videoFileId', 'materials.fileId']), { projection: { courseId: 1 } }).toArray(),
  ]);
  const others = activities.length
    ? await Course.collection.find({ _id: { $in: activities.map((row) => row.courseId) } }, { projection: { trainerId: 1, status: 1 } }).toArray()
    : [];
  return { pictures, courses: [...pictures, ...others] };
}

/** The courses whose DRAFT uses the file. */
async function draftCoursesUsing(fileId) {
  const drafts = await CourseDraft.collection
    .find(fileService.fileIdFilter(fileId, ['course.thumbnailFileId', 'activities.videoFileId', 'activities.materials.fileId']), { projection: { courseId: 1 } })
    .toArray();
  if (drafts.length === 0) return [];
  return Course.collection.find({ _id: { $in: drafts.map((row) => row.courseId) } }, { projection: { trainerId: 1, status: 1 } }).toArray();
}

const managesCourse = (user, course) => user.role === ROLES.ADMIN || String(course.trainerId) === String(user._id);

fileService.registerFileAccess(async (user, file) => {
  const { pictures, courses } = await liveCoursesUsing(file._id);
  if (pictures.some((course) => course.status !== COURSE_STATUS.DRAFT)) return true;
  for (const course of courses) {
    if (managesCourse(user, course)) return true;
    if (course.status !== COURSE_STATUS.DRAFT && [ROLES.MANAGER, ROLES.TRAINER].includes(user.role)) return true;
    if (await usage.hasCourse(user._id, course._id)) return true;
  }
  return (await draftCoursesUsing(file._id)).some((course) => managesCourse(user, course));
});

/** { fileId: { id, name, mimeType, size, kind, uploadedAt } } for the builder and course pages. */
const fileInfoMap = (fileIds) => fileService.fileInfoMap(fileIds);

/**
 * 422 unless the file is a ready file of this kind that the user uploaded (any file
 * for an admin), or one this course already uses (live or draft): the mock's requireVideoFile rule.
 */
function requireUsableFile(user, fileId, kind, { field, message, courseId }) {
  const usedByThisCourse = async (file) => {
    if (!courseId) return false;
    const [{ courses }, drafts] = await Promise.all([liveCoursesUsing(file._id), draftCoursesUsing(file._id)]);
    return [...courses, ...drafts].some((course) => String(course._id) === String(courseId));
  };
  return fileService.requireUsableFile(user, fileId, kind, { field, message, allowed: usedByThisCourse });
}

/** A copy of a file for a duplicated course or module (null when the file is gone). */
const copyFile = (fileId, user) => fileService.copyFile(fileId, user);

/** Deletes the files that no live course, draft or resource uses any more. */
const releaseFiles = (fileIds) => fileService.releaseFiles(fileIds);

module.exports = { fileInfoMap, requireUsableFile, copyFile, releaseFiles };
