/**
 * Mock "courses" table: the first part of the Step 4 data.
 * Step 4 adds modules, lessons, quizzes and target job roles.
 *
 * categoryId:              one of RESOURCE_TOPICS in src/constants/resources.js
 * certificateValidMonths:  how long the certificate is valid; null = no expiry.
 *                          Compliance training must be repeated every year.
 *
 * The other fields (explained once here, the same in every row):
 * id:               a unique key. The "crs_" start shows that it is a course id.
 * title:            the course name the interface shows.
 * lessonCount:      how many lessons the course has. Progress = lessons done / lessonCount.
 * durationMinutes:  how long the whole course takes. Used for the learning time total.
 * trainerId:        the id of the user who teaches the course (in src/data/users.js).
 */
// "export" lets the services import the array. Each object is one row.
export const courses = [
  // The four compliance courses come first. The demo uses them as mandatory
  // training. Their certificates are valid for 12 months, so they can expire.
  // HR policy course (taught by the admin).
  {
    id: 'crs_posh',
    title: 'Prevention of Sexual Harassment at Work',
    categoryId: 'hr-policies',
    lessonCount: 6,
    durationMinutes: 45,
    trainerId: 'usr_admin_01',
    certificateValidMonths: 12,
  },
  // HR policy course (taught by the admin).
  {
    id: 'crs_code_of_conduct',
    title: 'Code of Conduct and Business Ethics',
    categoryId: 'hr-policies',
    lessonCount: 4,
    durationMinutes: 30,
    trainerId: 'usr_admin_01',
    certificateValidMonths: 12,
  },
  // Security course (taught by the demo trainer).
  {
    id: 'crs_security_awareness',
    title: 'Security Awareness: Phishing and Passwords',
    categoryId: 'security',
    lessonCount: 5,
    durationMinutes: 40,
    trainerId: 'usr_trainer_01',
    certificateValidMonths: 12,
  },
  // Security course (taught by the admin).
  {
    id: 'crs_data_privacy',
    title: 'Data Privacy and Customer Data',
    categoryId: 'security',
    lessonCount: 5,
    durationMinutes: 35,
    trainerId: 'usr_admin_01',
    certificateValidMonths: 12,
  },
  // Skill courses from here on. Their certificates never expire (null).
  // Three software engineering courses, taught by the demo trainer.
  {
    id: 'crs_react_fundamentals',
    title: 'React Fundamentals',
    categoryId: 'software-engineering',
    lessonCount: 12,
    durationMinutes: 240,
    trainerId: 'usr_trainer_01',
    certificateValidMonths: null,
  },
  {
    id: 'crs_node_api',
    title: 'Building REST APIs with Node.js and Express',
    categoryId: 'software-engineering',
    lessonCount: 14,
    durationMinutes: 300,
    trainerId: 'usr_trainer_01',
    certificateValidMonths: null,
  },
  {
    id: 'crs_git_workflow',
    title: 'Git Workflow and Code Review',
    categoryId: 'software-engineering',
    lessonCount: 6,
    durationMinutes: 90,
    trainerId: 'usr_trainer_01',
    certificateValidMonths: null,
  },
  // AI course for every role.
  {
    id: 'crs_ai_at_work',
    title: 'Using AI Assistants Safely at Work',
    categoryId: 'ai-data',
    lessonCount: 5,
    durationMinutes: 60,
    trainerId: 'usr_admin_01',
    certificateValidMonths: null,
  },
  // Two leadership courses, for managers and future managers.
  {
    id: 'crs_first_team',
    title: 'Leading Your First Team',
    categoryId: 'leadership',
    lessonCount: 8,
    durationMinutes: 120,
    trainerId: 'usr_admin_01',
    certificateValidMonths: null,
  },
  {
    id: 'crs_feedback',
    title: 'Giving and Receiving Feedback',
    categoryId: 'leadership',
    lessonCount: 4,
    durationMinutes: 50,
    trainerId: 'usr_admin_01',
    certificateValidMonths: null,
  },
  // Sales course (Sneha Pillai takes it).
  {
    id: 'crs_discovery_calls',
    title: 'Discovery Calls That Work',
    categoryId: 'sales',
    lessonCount: 6,
    durationMinutes: 75,
    trainerId: 'usr_admin_01',
    certificateValidMonths: null,
  },
  // Finance course (Deepak Joshi takes it).
  {
    id: 'crs_excel_reporting',
    title: 'Excel for Finance Reporting',
    categoryId: 'finance-operations',
    lessonCount: 8,
    durationMinutes: 120,
    trainerId: 'usr_admin_01',
    certificateValidMonths: null,
  },
];
