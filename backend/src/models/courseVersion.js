/**
 * The published version of a course (security audit 2026-12-15).
 * Course.version counts the publishes. Courses saved before the field existed have no value (or 0
 * from the default): a course that was published then counts as version 1, a draft as 0.
 */
function courseVersionOf(course) {
  if (course?.version > 0) return course.version;
  return course?.publishedAt ? 1 : 0;
}

module.exports = { courseVersionOf };
