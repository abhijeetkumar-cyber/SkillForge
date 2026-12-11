/*
 * The addresses of the management workspace (Admin, Manager, Trainer). Pages build their links
 * with these helpers, so an address changes in one place only.
 */

// The root of the workspace.
export const WS = '/workspace';

/** The workspace addresses. Functions take the ids of the page. */
export const wsPath = Object.freeze({
  overview: WS,
  users: `${WS}/users`,
  trainees: `${WS}/trainees`,
  // One trainee's profile; tab: overview, courses, path, resources, assessments, activity.
  trainee: (userId, tab) => `${WS}/trainees/${userId}${tab ? `?tab=${tab}` : ''}`,
  // The editor of one trainee's learning path.
  traineePath: (userId) => `${WS}/trainees/${userId}/path`,
  trainers: `${WS}/trainers`,
  managers: `${WS}/managers`,
  courses: `${WS}/courses`,
  courseNew: `${WS}/courses/new`,
  course: (courseId) => `${WS}/courses/${courseId}`,
  courseEdit: (courseId, section) => `${WS}/courses/${courseId}/edit${section ? `?section=${section}` : ''}`,
  coursePreview: (courseId) => `${WS}/courses/${courseId}/preview`,
  builder: `${WS}/builder`,
  paths: `${WS}/paths`,
  groups: `${WS}/groups`,
  group: (groupId) => `${WS}/groups/${groupId}`,
  groupAssign: (groupId) => `${WS}/groups/${groupId}/assign`,
  assignments: `${WS}/assignments`,
  reviews: `${WS}/reviews`,
  review: (submissionId) => `${WS}/reviews/${submissionId}`,
  resources: `${WS}/resources`,
  departments: `${WS}/departments`,
  invitations: `${WS}/invitations`,
  reports: `${WS}/reports`,
  settings: `${WS}/settings`,
});
