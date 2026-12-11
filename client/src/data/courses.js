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
 * trainerId:        the id of the user who teaches the course (in src/data/users.js). The trainer edits the course.
 *
 * Course builder fields (added by seedCourse() to the seed rows, and set by courseBuilderService):
 * status:           COURSE_STATUS: draft, published or archived. Only published courses can be assigned.
 * description:      a short text about the course.
 * level:            beginner, intermediate or advanced (COURSE_LEVELS).
 * objectives:       a list of short "you will be able to" sentences.
 * prerequisites:    a short text: what the learner needs first (empty when nothing).
 * thumbnailFileId:  the id of an uploaded image in the browser file store, or null.
 * createdAt, updatedAt, publishedAt, archivedAt: ISO date strings (null when it did not happen).
 */
// The localStorage "database": courses made or changed in the course builder stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';

// The seed rows: the twelve courses of the demo, as the first run of the app sees them.
// seedCourse() below adds the course builder fields to each one.
const SEED_COURSES = [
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

// The description, level and objectives of each seed course, by course id.
const SEED_DETAILS = {
  crs_posh: ['What sexual harassment is, how the Internal Committee works, and what each employee must do.', 'beginner', ['Recognise sexual harassment at work', 'Explain how a complaint is made and handled', 'Know your own duties as a colleague and a bystander']],
  crs_code_of_conduct: ['The standards we work by: honesty, conflicts of interest, gifts, and how to speak up.', 'beginner', ['Apply the code of conduct to daily decisions', 'Spot a conflict of interest', 'Know how to raise a concern safely']],
  crs_security_awareness: ['Spot phishing, keep accounts safe with strong passwords and two-step sign-in, and report incidents.', 'beginner', ['Recognise a phishing message', 'Set up strong passwords and two-step sign-in', 'Report a security incident quickly']],
  crs_data_privacy: ['Personal data under the DPDP Act, and how to handle customer data day to day.', 'beginner', ['Explain what personal data is', 'Handle customer data with the right care', 'Know what to do after a data incident']],
  crs_react_fundamentals: ['Components, props, state, effects and hooks: build interactive interfaces with React 19.', 'intermediate', ['Build components with props and state', 'Load data with effects', 'Use the common hooks correctly']],
  crs_node_api: ['Build a REST API with Express: routes, middleware, validation, authentication and tests.', 'intermediate', ['Create routes and middleware', 'Validate input and return clear errors', 'Test and ship an API']],
  crs_git_workflow: ['Branches, commits, pull requests, reviews and merge conflicts in a team.', 'beginner', ['Work on branches with clear commits', 'Open and review a pull request', 'Resolve a merge conflict']],
  crs_ai_at_work: ['Use AI assistants safely: what to share, how to check the output, and company rules.', 'beginner', ['Decide what data an AI tool may see', 'Check AI output before you use it', 'Follow the company AI policy']],
  crs_first_team: ['The first steps of a new team lead: one-on-ones, goals and hard conversations.', 'intermediate', ['Move from peer to team lead', 'Run useful one-on-ones', 'Handle a hard situation calmly']],
  crs_feedback: ['Give feedback that helps, and take feedback without getting defensive.', 'beginner', ['Give specific, kind feedback', 'Receive feedback and act on it']],
  crs_discovery_calls: ['Prepare, ask good questions and follow up, so a first sales call finds the real need.', 'intermediate', ['Prepare for a discovery call', 'Ask open questions that find the need', 'Follow up with a clear next step']],
  crs_excel_reporting: ['Clean data, lookups, SUMIFS, pivot tables and charts for monthly finance reports.', 'intermediate', ['Clean raw data before reporting', 'Use lookups and SUMIFS', 'Build pivot tables and clear charts']],
};

// The date the demo courses were made and published.
const SEED_DATE = '2026-01-15T09:00:00.000Z';

/** A seed row with the course builder fields: published, with its description, level and objectives. */
function seedCourse(row) {
  const [description, level, objectives] = SEED_DETAILS[row.id] ?? ['', 'beginner', []];
  return {
    ...row,
    status: 'published',
    description,
    level,
    objectives,
    prerequisites: '',
    thumbnailFileId: null,
    createdAt: SEED_DATE,
    updatedAt: SEED_DATE,
    publishedAt: SEED_DATE,
    archivedAt: null,
  };
}

// The name of the table in localStorage ("v3": the course builder fields were added).
const COURSES_TABLE = 'courses.v3';

// "export" lets the services import the array: the saved table, or the seed rows the first time.
// Every module gets this same array, so a course the builder adds is seen everywhere.
export const courses = loadTable(COURSES_TABLE, SEED_COURSES.map(seedCourse));

/** Save the table after a service changed it (Phase 2: the database saves each change). */
export function saveCourses() {
  saveTable(COURSES_TABLE, courses);
}
