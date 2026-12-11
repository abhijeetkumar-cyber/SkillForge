// The activity kinds (quiz and assignment).
import { ACTIVITY_TYPES } from '@/constants/learning';
// The question kinds and the hand-in formats.
import { QUESTION_KINDS, SUBMISSION_FORMATS } from '@/constants/courses';

/*
 * The final assessment of each demo course: one final quiz, then one final assignment.
 * Every course ends with a "Final assessment" chapter (isFinal: true) that holds these two items.
 * A course is completed only when the final quiz is passed and the trainer passed the final assignment.
 *
 * data/courseActivities.js adds these rows to the seed, and adds them once to saved tables
 * (a migration on load). The ids are fixed, so a trainee's progress keeps pointing to them.
 *
 * Fields of each entry:
 * courseId:   the course (an id in src/data/courses.js).
 * code:       the short code of the course ids ("posh" in act_posh_01).
 * quiz:       the final quiz: title, minutes, instructions, passPercent, maxAttempts, retakeAllowed
 *             and questions ({ id, kind, text, options, answerIndex }).
 * assignment: the final assignment: title, minutes, prompt, instructions, checklist, marks,
 *             passPercent, formats, maxAttempts, retakeAllowed.
 */

// Short helpers that keep each question on one line.
// mc(): a multiple-choice question with 4 options and the index of the right one.
const mc = (id, text, options, answerIndex) => ({ id, kind: QUESTION_KINDS.MULTIPLE_CHOICE, text, options, answerIndex });
// tf(): a true/false question (0 = True, 1 = False).
const tf = (id, text, isTrue) => ({ id, kind: QUESTION_KINDS.TRUE_FALSE, text, options: ['True', 'False'], answerIndex: isTrue ? 0 : 1 });

// The rules every final quiz shares: 70% to pass, three tries.
const QUIZ_RULES = { passPercent: 70, maxAttempts: 3, retakeAllowed: true, minutes: 10 };
// The rules every final assignment shares: 20 marks, 60% to pass, a second hand-in after a return.
const ASSIGNMENT_RULES = { marks: 20, passPercent: 60, maxAttempts: 2, retakeAllowed: true, minutes: 30, dueInDays: null };
// The instructions every final quiz shows before the first question.
const QUIZ_INSTRUCTIONS = 'Answer every question. You need 70% to pass. You have 3 attempts.';

// "export" lets data/courseActivities.js import the list. One entry per demo course.
export const FINAL_ASSESSMENTS = [
  {
    courseId: 'crs_posh',
    code: 'posh',
    quiz: {
      title: 'POSH Final Quiz',
      questions: [
        mc('q1', 'Which of these can be sexual harassment?', ['A sexual joke in a team chat', 'A meeting that runs late', 'Feedback on a missed deadline', 'A request to update a report'], 0),
        mc('q2', 'How long does the Internal Committee have to finish an inquiry?', ['30 days', '60 days', '90 days', '1 year'], 2),
        tf('q3', 'The intent of the person matters more than the effect on the person who faced the behaviour.', false),
        mc('q4', 'A team member tells you about harassment. What do you do first?', ['Confront the colleague yourself', 'Listen, keep it confidential and explain the Internal Committee', 'Post about it in the team channel', 'Ask both people to settle it'], 1),
        tf('q5', 'Retaliation against a person who complains is also reported to the Internal Committee.', true),
      ],
    },
    assignment: {
      title: 'POSH Final Assignment: A Safe Team Plan',
      prompt: 'You lead a team of eight people that works at a client site two days each week. Write a short plan that keeps your team safe from sexual harassment and tells them how to raise a concern.',
      instructions: 'Write 150 to 300 words. Use the terms from the course: Internal Committee, written complaint, confidentiality and retaliation.',
      checklist: ['Explains how and where to make a written complaint', 'Covers the client site and travel as part of the workplace', 'States that retaliation is not allowed and how to report it'],
      formats: [SUBMISSION_FORMATS.TEXT],
    },
  },
  {
    courseId: 'crs_code_of_conduct',
    code: 'conduct',
    quiz: {
      title: 'Code of Conduct Final Quiz',
      questions: [
        mc('q1', 'A vendor offers you an expensive watch during a contract review. What do you do?', ['Accept it if nobody sees', 'Decline it and tell your manager', 'Accept it and share it with the team', 'Ask for a cheaper gift'], 1),
        tf('q2', 'You must tell your manager about a conflict of interest, even when you think it does not affect your work.', true),
        mc('q3', 'Where can you raise a concern about misconduct?', ['Only with the CEO', 'Your manager, HR or the speak-up channel', 'Only on social media', 'Nowhere, unless you have proof'], 1),
        mc('q4', 'What protects a person who speaks up in good faith?', ['Nothing', 'The no-retaliation rule', 'A written contract with the manager', 'Their seniority'], 1),
      ],
    },
    assignment: {
      title: 'Code of Conduct Final Assignment: Handle a Conflict of Interest',
      prompt: 'Your cousin owns a company that bids for a contract your team will award. Write what you do, who you tell and how you keep the decision fair.',
      instructions: 'Write 150 to 300 words. Say each step in the order you take it.',
      checklist: ['Tells the manager about the conflict at once and in writing', 'Steps out of the decision for this contract', 'Explains why this keeps the decision fair and trusted'],
      formats: [SUBMISSION_FORMATS.TEXT],
    },
  },
  {
    courseId: 'crs_security_awareness',
    code: 'security',
    quiz: {
      title: 'Security Awareness Final Quiz',
      questions: [
        mc('q1', 'An email says "Your account closes in 1 hour. Click here." What is the strongest sign of phishing?', ['It has a logo', 'It creates urgency and asks you to click', 'It was sent in the morning', 'It has your name'], 1),
        mc('q2', 'Which password is the strongest?', ['Password123!', 'Rahul1990', 'blue-kettle-river-window', 'qwerty'], 2),
        tf('q3', 'Multi-factor authentication stops most attacks that use a stolen password.', true),
        mc('q4', 'You clicked a link in a suspicious email. What do you do first?', ['Nothing, if the page looked normal', 'Report it to the security team at once', 'Delete the email and forget it', 'Forward it to your team'], 1),
      ],
    },
    assignment: {
      title: 'Security Final Assignment: Check Your Own Accounts',
      prompt: 'Review three of your work accounts (for example email, code hosting and chat). For each account, write what protects it now and one change you make to protect it better.',
      instructions: 'Do not write any password or secret in your answer. Write 150 to 300 words, or upload a short PDF.',
      checklist: ['Covers three accounts without any password or secret', 'Names MFA and password manager use where they apply', 'Gives one clear improvement for each account'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.FILE],
    },
  },
  {
    courseId: 'crs_data_privacy',
    code: 'privacy',
    quiz: {
      title: 'Data Privacy Final Quiz',
      questions: [
        mc('q1', 'Which of these is personal data?', ['A customer phone number', 'The office address of a public company', 'A product price list', 'A public holiday list'], 0),
        tf('q2', 'You can copy customer data to a personal laptop if you delete it later.', false),
        mc('q3', 'Under the DPDP Act, what must you have before you process personal data for a purpose?', ['A paid licence', 'A valid reason, such as consent', 'Approval from every employee', 'A printed copy'], 1),
        mc('q4', 'You see customer data in a public file share. What do you do?', ['Download a copy to check it', 'Report it to the privacy team at once', 'Wait for someone else to report it', 'Share the link with your team'], 1),
      ],
    },
    assignment: {
      title: 'Data Privacy Final Assignment: Map the Data in Your Project',
      prompt: 'Pick one project you know. List the personal data it collects, where the data is stored, who can see it and how long it is kept. Name one privacy risk and how you reduce it.',
      instructions: 'Use made-up names only. Write 150 to 300 words, or upload a table as a PDF.',
      checklist: ['Lists the personal data, where it is stored and who can see it', 'States how long the data is kept', 'Names a real risk and a practical way to reduce it'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.FILE],
    },
  },
  {
    courseId: 'crs_react_fundamentals',
    code: 'react',
    quiz: {
      title: 'React Fundamentals Final Quiz',
      questions: [
        mc('q1', 'Why does each item in a list need a key?', ['To style it', 'So React can match items between renders', 'To make it clickable', 'To sort the list'], 1),
        tf('q2', 'Calling a state setter changes the state variable at once, in the same render.', false),
        mc('q3', 'When does an effect with an empty dependency array run?', ['Before every render', 'After the first render only', 'Never', 'On every click'], 1),
        mc('q4', 'Which hook keeps a value between renders without causing a new render?', ['useState', 'useRef', 'useEffect', 'useMemo'], 1),
        tf('q5', 'A custom hook is a function whose name starts with "use" and that calls other hooks.', true),
      ],
    },
    assignment: {
      title: 'React Final Assignment: Build a Small Search List',
      prompt: 'Build a component that loads a list of users from an API, shows a loading state and an error state, and filters the list as the user types in a search box.',
      instructions: 'Hand in a link to your code (a repository or a sandbox), and write a short note about your state and effects.',
      checklist: ['Shows loading, error and empty states', 'Uses a controlled input and derives the filtered list instead of storing it twice', 'Cleans up or ignores a request that finishes after the component is gone'],
      formats: [SUBMISSION_FORMATS.LINK, SUBMISSION_FORMATS.TEXT],
    },
  },
  {
    courseId: 'crs_node_api',
    code: 'node',
    quiz: {
      title: 'Node.js API Final Quiz',
      questions: [
        mc('q1', 'Which status code fits a request with a missing required field?', ['200', '201', '400', '500'], 2),
        mc('q2', 'What does middleware in Express receive?', ['Only the request', 'req, res and next', 'Only the database', 'The browser window'], 1),
        tf('q3', 'You store user passwords as plain text so you can email them to users.', false),
        mc('q4', 'Where do you keep a secret such as a database password?', ['In the source code', 'In an environment variable', 'In a public README', 'In the browser'], 1),
      ],
    },
    assignment: {
      title: 'Node.js Final Assignment: A Tested Endpoint',
      prompt: 'Build POST /api/notes in Express. It validates the body, saves the note in memory, answers 201 with the note, and answers 400 with a clear error for a bad body. Add two tests with Supertest.',
      instructions: 'Hand in a link to your repository and a short note on how you handle errors.',
      checklist: ['Validates the body and answers 400 with a clear message', 'Answers 201 with the saved note', 'Has passing tests for the good and the bad request'],
      formats: [SUBMISSION_FORMATS.LINK, SUBMISSION_FORMATS.TEXT],
    },
  },
  {
    courseId: 'crs_git_workflow',
    code: 'git',
    quiz: {
      title: 'Git Workflow Final Quiz',
      questions: [
        mc('q1', 'What makes a good commit message?', ['"fix"', 'A short summary of what changed and why', 'The date', 'Your name'], 1),
        tf('q2', 'A pull request should be small enough for a reviewer to read in one sitting.', true),
        mc('q3', 'Git shows conflict markers in a file. What do you do?', ['Delete the file', 'Edit the file to keep the right code, then remove the markers and commit', 'Push the markers', 'Force-push the other branch'], 1),
        mc('q4', 'Where do you start new work?', ['On main directly', 'On a new branch from the latest main', 'On a colleague\'s branch', 'In a copy of the folder'], 1),
      ],
    },
    assignment: {
      title: 'Git Final Assignment: Review a Change',
      prompt: 'Open any small pull request you can see (in your team or an open-source project). Write a review: what the change does, two things done well and two clear, kind suggestions.',
      instructions: 'Add the link to the pull request and write 150 to 300 words.',
      checklist: ['Summarises the change correctly', 'Gives specific, kind suggestions', 'Separates must-fix points from nice-to-have points'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.LINK],
    },
  },
  {
    courseId: 'crs_ai_at_work',
    code: 'ai',
    quiz: {
      title: 'AI at Work Final Quiz',
      questions: [
        mc('q1', 'Which of these can you paste into a public AI tool?', ['A client contract', 'A customer list', 'A general question with no company data', 'Source code under a client NDA'], 2),
        tf('q2', 'AI output can sound confident and still be wrong.', true),
        mc('q3', 'Before you use AI-written code, what do you do?', ['Ship it at once', 'Read it, test it and check the licence', 'Ask the AI if it is correct', 'Rename the variables'], 1),
        mc('q4', 'Who is responsible for work you hand in that an AI helped with?', ['The AI vendor', 'You', 'Nobody', 'Your manager only'], 1),
      ],
    },
    assignment: {
      title: 'AI at Work Final Assignment: A Checked AI Draft',
      prompt: 'Use an approved AI assistant to draft a short help article on a topic from your work, with no company data in the prompt. Then check it and correct it. Hand in your prompt, the draft and your corrections.',
      instructions: 'Write 150 to 300 words about what you changed and why, or upload a PDF.',
      checklist: ['The prompt has no confidential data', 'Finds and corrects at least two errors or weak points', 'Explains how the facts were checked'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.FILE],
    },
  },
  {
    courseId: 'crs_first_team',
    code: 'team',
    quiz: {
      title: 'Leading Your First Team Final Quiz',
      questions: [
        mc('q1', 'What is the main goal of a one-on-one?', ['Status reporting for the manager', 'Time for the team member\'s topics, growth and blockers', 'Reviewing the team budget', 'Planning the office party'], 1),
        tf('q2', 'A good goal is specific and has a date.', true),
        mc('q3', 'Two team members disagree in a meeting. What do you do first?', ['Pick a side at once', 'Let each person explain their view and find the shared goal', 'End the meeting', 'Ignore it'], 1),
        mc('q4', 'When you delegate a task, what do you agree on?', ['Nothing, people work it out', 'The outcome, the deadline and when to check in', 'Only the deadline', 'Every step of the work'], 1),
      ],
    },
    assignment: {
      title: 'Team Lead Final Assignment: Your First 30 Days Plan',
      prompt: 'Write your plan for your first 30 days as a team lead: who you meet, what you learn about the work, one goal you set with the team and how you check progress.',
      instructions: 'Write 150 to 300 words, or upload a one-page PDF.',
      checklist: ['Plans one-on-ones with every team member', 'Sets one specific goal with a date', 'Says how progress is checked and shared'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.FILE],
    },
  },
  {
    courseId: 'crs_feedback',
    code: 'feedback',
    quiz: {
      title: 'Feedback Skills Final Quiz',
      questions: [
        mc('q1', 'What does SBI stand for?', ['Situation, Behaviour, Impact', 'Skill, Budget, Idea', 'Start, Build, Improve', 'Status, Blocker, Issue'], 0),
        tf('q2', 'Corrective feedback works best in private and soon after the event.', true),
        mc('q3', 'Someone gives you feedback you disagree with. What do you do first?', ['Defend yourself at once', 'Listen, ask questions and thank them', 'Change the subject', 'Give feedback back'], 1),
        mc('q4', 'Which is specific, positive feedback?', ['"Good job."', '"Your summary at the start of the demo helped the client follow."', '"You are great."', '"Nice."'], 1),
      ],
    },
    assignment: {
      title: 'Feedback Final Assignment: Write Two SBI Messages',
      prompt: 'Write one positive and one corrective feedback message for a real or made-up colleague. Use the SBI model for both, and say when and where you give each one.',
      instructions: 'Use made-up names. Write 150 to 300 words.',
      checklist: ['Both messages use situation, behaviour and impact', 'The corrective message is private, timely and kind', 'The positive message is specific'],
      formats: [SUBMISSION_FORMATS.TEXT],
    },
  },
  {
    courseId: 'crs_discovery_calls',
    code: 'discovery',
    quiz: {
      title: 'Discovery Calls Final Quiz',
      questions: [
        mc('q1', 'Which is an open question?', ['"Do you use Excel?"', '"How does your team report sales today?"', '"Is the budget approved?"', '"Can we meet on Monday?"'], 1),
        tf('q2', 'You research the client before the call.', true),
        mc('q3', 'What does the follow-up email contain?', ['Only a price', 'A summary, the agreed next steps and dates', 'A long product brochure', 'Nothing, a call is enough'], 1),
        mc('q4', 'Qualifying an opportunity checks...', ['Only the client\'s logo', 'Need, budget, decision maker and timing', 'Only the price', 'The weather'], 1),
      ],
    },
    assignment: {
      title: 'Discovery Calls Final Assignment: Plan a Call',
      prompt: 'Plan a discovery call with a made-up mid-size retail company that wants better sales reports. Write your agenda, five open questions and the follow-up email you send after the call.',
      instructions: 'Write 150 to 300 words, or upload a PDF.',
      checklist: ['The agenda has a clear goal and a time plan', 'The questions are open and cover need, budget, decision and timing', 'The follow-up email lists the next steps with dates'],
      formats: [SUBMISSION_FORMATS.TEXT, SUBMISSION_FORMATS.FILE],
    },
  },
  {
    courseId: 'crs_excel_reporting',
    code: 'excel',
    quiz: {
      title: 'Excel Reporting Final Quiz',
      questions: [
        mc('q1', 'Which function finds a value in a table and works to the left too?', ['VLOOKUP', 'XLOOKUP', 'SUM', 'COUNT'], 1),
        tf('q2', 'You clean the data (blanks, duplicates, numbers stored as text) before you build a pivot table.', true),
        mc('q3', 'Which chart shows a trend over twelve months best?', ['Pie chart', 'Line chart', '3D column chart', 'Doughnut chart'], 1),
        mc('q4', 'Which formula totals the amount for one department and one month?', ['SUM', 'SUMIFS', 'COUNTA', 'AVERAGE'], 1),
      ],
    },
    assignment: {
      title: 'Excel Final Assignment: A Monthly Cost Report',
      prompt: 'Build a monthly cost report from a sample export of at least 50 rows: clean the data, total the costs by department and month with a pivot table or SUMIFS, and add one chart with a clear title.',
      instructions: 'Upload your workbook as a PDF or a file, and write a short note on how you checked the totals.',
      checklist: ['The data is cleaned before it is totalled', 'Totals by department and month are correct', 'The chart fits the question and has a message title'],
      formats: [SUBMISSION_FORMATS.FILE, SUBMISSION_FORMATS.TEXT],
    },
  },
];

/** The id of a course's final chapter. Seed courses use their short code; other courses use the course id. */
export function finalChapterIdOf(courseId, code = null) {
  // A seed course: "chp_posh_final". Any other course: "chp_final_<course id without crs_>".
  return code ? `chp_${code}_final` : `chp_final_${courseId.replace(/^crs_/, '')}`;
}

/** The chapter row and the two activity rows of one entry (orders after the last activity). */
export function finalRowsOf(entry, lastOrder) {
  const chapterId = finalChapterIdOf(entry.courseId, entry.code);
  return {
    chapter: { id: chapterId, courseId: entry.courseId, order: 0, title: 'Final assessment', description: 'Pass the final quiz, then hand in the final assignment.', isFinal: true },
    activities: [
      {
        id: `act_${entry.code}_fq`,
        courseId: entry.courseId,
        chapterId,
        order: lastOrder + 1,
        type: ACTIVITY_TYPES.QUIZ,
        description: 'The final quiz of the course.',
        instructions: QUIZ_INSTRUCTIONS,
        materials: [],
        ...QUIZ_RULES,
        ...entry.quiz,
      },
      {
        id: `act_${entry.code}_fa`,
        courseId: entry.courseId,
        chapterId,
        order: lastOrder + 2,
        type: ACTIVITY_TYPES.ASSIGNMENT,
        description: 'The final assignment. Your trainer reviews it.',
        materials: [],
        ...ASSIGNMENT_RULES,
        ...entry.assignment,
      },
    ],
  };
}
