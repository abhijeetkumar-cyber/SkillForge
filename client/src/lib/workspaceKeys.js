/*
 * The TanStack Query keys of the management workspace. They all start with "ws", so one call
 * (queryClient.invalidateQueries({ queryKey: ['ws'] })) refreshes every workspace list after a change.
 * The keys of the older pages are in lib/queryClient.js.
 */
export const wsKeys = {
  // Everything of the workspace.
  all: ['ws'],
  overview: ['ws', 'overview'],
  users: (filters) => ['ws', 'users', filters],
  staff: (role) => ['ws', 'staff', role],
  catalogue: (filters) => ['ws', 'catalogue', filters],
  reports: (filters) => ['ws', 'reports', filters],
  settings: ['ws', 'settings'],
  invites: ['ws', 'invites'],
  // The options of the invite forms (departments, managers, trainers).
  inviteOptions: ['ws', 'invites', 'options'],
  departments: ['ws', 'departments'],
  groups: (filters) => ['ws', 'groups', filters],
  group: (groupId) => ['ws', 'group', groupId],
  paths: (filters) => ['ws', 'paths', filters],
  traineePath: (userId) => ['ws', 'trainee-path', userId],
  templates: ['ws', 'path-templates'],
  assignments: (filters) => ['ws', 'assignments', filters],
  submissions: (filters) => ['ws', 'submissions', filters],
  submission: (id) => ['ws', 'submission', id],
  resources: (filters) => ['ws', 'trainee-resources', filters],
  traineeResources: (userId) => ['ws', 'trainee-resources', 'of', userId],
  traineeActivity: (userId) => ['ws', 'activity', userId],
  profile: (userId) => ['ws', 'profile', userId],
  supervision: (filters) => ['ws', 'supervision', filters],
  trainers: ['ws', 'trainers'],
  managers: ['ws', 'managers'],
  assignableTrainees: ['ws', 'assignable-trainees'],
  assignableCourses: (userId) => ['ws', 'assignable-courses', userId],
};
