// ACTIVITY_TYPES gives the activity kinds: lesson, video, quiz, assignment and practical task.
import { ACTIVITY_TYPES } from '@/constants/learning';
// The localStorage "database": units and activities made in the course builder stay after a refresh.
import { loadTable, saveTable } from '@/lib/mockDb';
// The final quiz and final assignment of each demo course, and the rows they make.
import { FINAL_ASSESSMENTS, finalRowsOf } from '@/data/finalAssessments';
// The courses table: lessonCount follows the number of activities.
import { courses, saveCourses } from '@/data/courses';

/**
 * Mock "course chapters" and "course activities" tables: the learning content of each course.
 * The course service reads these rows. The course page shows each activity as one checkpoint on the path.
 * The number of activities in a course is always equal to its lessonCount in src/data/courses.js,
 * because profile progress = completed activities / lessonCount.
 *
 * Chapter fields (the same in every chapter row):
 * id:        a unique key, "chp_<course short code>_<number>". The "chp_" start shows a chapter id.
 * courseId:  the course that has the chapter (an id in src/data/courses.js).
 * order:     the position of the chapter in its course, from 1.
 * title:     the chapter name the interface shows.
 *
 * Activity fields (the same in every activity row):
 * id:         a unique key, "act_<course short code>_<two-digit order>". The "act_" start shows an activity id.
 * courseId:   the course that has the activity (an id in src/data/courses.js).
 * chapterId:  the chapter that has the activity (an id in courseChapters, same course).
 * order:      the position of the activity in its course, from 1 to lessonCount, with no gaps.
 *             The learner takes the activities in this order.
 * type:       one of ACTIVITY_TYPES (lesson, video, quiz or assignment).
 * title:      the activity name the interface shows.
 * minutes:    about how long the activity takes the learner.
 *
 * Fields for each type (only the row of that type has them):
 * lesson      content:          exactly 3 paragraphs of reading text.
 * video       durationSeconds:  how long the demo video plays (12 to 20 seconds).
 *             keyPoints:        exactly 4 short sentences. The player shows one per slide.
 * quiz        questions:        exactly 3 questions. Each question has:
 *                               id (q1, q2 or q3), text, options (exactly 4 answers)
 *                               and answerIndex (the position of the correct option, 0 to 3).
 * assignment  prompt:           the written task (2 or 3 sentences).
 *             checklist:        exactly 3 things a good answer covers.
 *
 * The course builder (courseBuilderService) adds rows with more fields:
 * every row   materials:        files, links and notes under the activity (see MATERIAL_KINDS).
 * chapter     description:      a short text about the unit (a "module" in the builder).
 * video       videoFileId, videoUrl: an uploaded video, or a link to one (the seed videos have neither).
 * quiz        questions[].kind: multiple-choice, true-false or short-answer (the seed questions are multiple choice);
 *             passPercent:      the pass mark (default QUIZ_PASS_PERCENT).
 * assignment, practical: instructions, marks, passPercent, dueInDays, formats (what to hand in).
 * The seed rows are the demo content; the "Seed" lists below are the first run of the app.
 *
 * Final assessment: every course ends with one chapter that has isFinal: true ("Final assessment").
 * It holds one final quiz, then one final assignment (src/data/finalAssessments.js has their text).
 * Lessons and videos may also have intro ("What you will learn") and videoUrl (a YouTube, Vimeo or
 * other video link). Quizzes and assignments may have maxAttempts (null = no limit) and retakeAllowed.
 */
// "export" lets the service import the array. Each object is one row.
const SEED_CHAPTERS = [
  // Prevention of Sexual Harassment at Work.
  { id: 'chp_posh_1', courseId: 'crs_posh', order: 1, title: 'Understanding Sexual Harassment' },
  { id: 'chp_posh_2', courseId: 'crs_posh', order: 2, title: 'The Internal Committee and Complaints' },
  { id: 'chp_posh_3', courseId: 'crs_posh', order: 3, title: 'Your Role at Work' },
  // Code of Conduct and Business Ethics.
  { id: 'chp_conduct_1', courseId: 'crs_code_of_conduct', order: 1, title: 'Our Standards' },
  { id: 'chp_conduct_2', courseId: 'crs_code_of_conduct', order: 2, title: 'Speaking Up' },
  // Security Awareness: Phishing and Passwords.
  { id: 'chp_security_1', courseId: 'crs_security_awareness', order: 1, title: 'Spotting Phishing' },
  { id: 'chp_security_2', courseId: 'crs_security_awareness', order: 2, title: 'Passwords and Accounts' },
  { id: 'chp_security_3', courseId: 'crs_security_awareness', order: 3, title: 'Report and Respond' },
  // Data Privacy and Customer Data.
  { id: 'chp_privacy_1', courseId: 'crs_data_privacy', order: 1, title: 'Personal Data and the DPDP Act' },
  { id: 'chp_privacy_2', courseId: 'crs_data_privacy', order: 2, title: 'Handling Customer Data' },
  // React Fundamentals.
  { id: 'chp_react_1', courseId: 'crs_react_fundamentals', order: 1, title: 'Thinking in Components' },
  { id: 'chp_react_2', courseId: 'crs_react_fundamentals', order: 2, title: 'State and Events' },
  { id: 'chp_react_3', courseId: 'crs_react_fundamentals', order: 3, title: 'Effects and Data' },
  { id: 'chp_react_4', courseId: 'crs_react_fundamentals', order: 4, title: 'Hooks and React 19 Patterns' },
  // Building REST APIs with Node.js and Express.
  { id: 'chp_node_1', courseId: 'crs_node_api', order: 1, title: 'Express Basics' },
  { id: 'chp_node_2', courseId: 'crs_node_api', order: 2, title: 'Middleware, Validation and Errors' },
  { id: 'chp_node_3', courseId: 'crs_node_api', order: 3, title: 'Authentication Basics' },
  { id: 'chp_node_4', courseId: 'crs_node_api', order: 4, title: 'Testing and Shipping' },
  // Git Workflow and Code Review.
  { id: 'chp_git_1', courseId: 'crs_git_workflow', order: 1, title: 'Branches and Commits' },
  { id: 'chp_git_2', courseId: 'crs_git_workflow', order: 2, title: 'Pull Requests and Reviews' },
  { id: 'chp_git_3', courseId: 'crs_git_workflow', order: 3, title: 'Merge Conflicts' },
  // Using AI Assistants Safely at Work.
  { id: 'chp_ai_1', courseId: 'crs_ai_at_work', order: 1, title: 'Using AI Safely' },
  { id: 'chp_ai_2', courseId: 'crs_ai_at_work', order: 2, title: 'Checking AI Output' },
  // Leading Your First Team.
  { id: 'chp_team_1', courseId: 'crs_first_team', order: 1, title: 'From Peer to Team Lead' },
  { id: 'chp_team_2', courseId: 'crs_first_team', order: 2, title: 'One-on-Ones and Goals' },
  { id: 'chp_team_3', courseId: 'crs_first_team', order: 3, title: 'Handling Hard Situations' },
  // Giving and Receiving Feedback.
  { id: 'chp_feedback_1', courseId: 'crs_feedback', order: 1, title: 'Giving Feedback' },
  { id: 'chp_feedback_2', courseId: 'crs_feedback', order: 2, title: 'Receiving Feedback' },
  // Discovery Calls That Work.
  { id: 'chp_discovery_1', courseId: 'crs_discovery_calls', order: 1, title: 'Preparing for the Call' },
  { id: 'chp_discovery_2', courseId: 'crs_discovery_calls', order: 2, title: 'Asking Good Questions' },
  { id: 'chp_discovery_3', courseId: 'crs_discovery_calls', order: 3, title: 'After the Call' },
  // Excel for Finance Reporting.
  { id: 'chp_excel_1', courseId: 'crs_excel_reporting', order: 1, title: 'Clean Data First' },
  { id: 'chp_excel_2', courseId: 'crs_excel_reporting', order: 2, title: 'Lookups and Formulas' },
  { id: 'chp_excel_3', courseId: 'crs_excel_reporting', order: 3, title: 'Pivot Tables and Charts' },
];

const SEED_ACTIVITIES = [
  // Prevention of Sexual Harassment at Work (6 activities): the POSH Act 2013,
  // the Internal Committee, the complaint process and what each employee must do.
  { id: 'act_posh_01', courseId: 'crs_posh', chapterId: 'chp_posh_1', order: 1, type: ACTIVITY_TYPES.VIDEO, title: 'What the POSH Act Covers', minutes: 6, durationSeconds: 16,
    keyPoints: [
      'The POSH Act 2013 protects women from sexual harassment at the workplace.',
      'Our company policy protects every employee, whatever their gender.',
      'The workplace includes client sites, work travel and company transport.',
      'Every office with 10 or more employees must have an Internal Committee.',
    ] },
  { id: 'act_posh_02', courseId: 'crs_posh', chapterId: 'chp_posh_1', order: 2, type: ACTIVITY_TYPES.LESSON, title: 'What Counts as Sexual Harassment', minutes: 10,
    content: [
      'Sexual harassment is any unwelcome behaviour of a sexual nature. It can be physical contact, a request for sexual favours or sexual remarks. It can also be showing pornography or any other unwelcome physical, verbal or non-verbal conduct of a sexual nature.',
      'The effect on the person matters more than the intent of the other person. A joke that one person finds funny can be harassment for another person. Messages, emails and chat comments count in the same way as words said in person.',
      'Some behaviour makes the work environment hostile or threatens the job of the person. For example, a manager hints that a promotion depends on a personal favour. This is serious harassment, and the Act names it directly.',
    ] },
  { id: 'act_posh_03', courseId: 'crs_posh', chapterId: 'chp_posh_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'The Internal Committee', minutes: 10,
    content: [
      'The Internal Committee (IC) receives and investigates complaints. A senior woman employee leads it as the Presiding Officer. At least half of its members are women, and one member is from an outside NGO or is an expert on the subject.',
      'The person who faced harassment makes a written complaint to the IC. The complaint is normally made within 3 months of the incident. The IC can extend this time by another 3 months for a good reason.',
      'The IC must finish the inquiry within 90 days. The employer must act on the IC report within 60 days. The identities of the people involved and the details of the case stay confidential.',
    ] },
  { id: 'act_posh_04', courseId: 'crs_posh', chapterId: 'chp_posh_2', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'POSH Basics Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'Within what time is a complaint normally made to the Internal Committee?', options: ['Within 7 days of the incident', 'Within 3 months of the incident', 'Within 1 year of the incident', 'There is no time limit'], answerIndex: 1 },
      { id: 'q2', text: 'Who leads the Internal Committee as the Presiding Officer?', options: ['The head of HR', 'An external lawyer', 'The CEO of the company', 'A senior woman employee'], answerIndex: 3 },
      { id: 'q3', text: 'Which workplaces must form an Internal Committee?', options: ['Only companies with 500 or more employees', 'Only government offices', 'Every office with 10 or more employees', 'Only offices that had a complaint before'], answerIndex: 2 },
    ] },
  { id: 'act_posh_05', courseId: 'crs_posh', chapterId: 'chp_posh_3', order: 5, type: ACTIVITY_TYPES.LESSON, title: 'Bystanders and Managers', minutes: 8,
    content: [
      'If you see harassment, do not ignore it. You can check on the person, note what you saw and tell them about the Internal Committee. You can also report it yourself with their consent.',
      'Managers have more duties. When a team member raises a concern, listen, keep it confidential and guide them to the IC. Do not investigate alone and do not ask the two people to settle it between themselves.',
      'Retaliation against a person who complains or helps an inquiry is not allowed. This includes bad ratings, removal from projects or social exclusion. Report retaliation to the IC in the same way as harassment.',
    ] },
  { id: 'act_posh_06', courseId: 'crs_posh', chapterId: 'chp_posh_3', order: 6, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Respond to a Reported Concern', minutes: 20,
    prompt: 'A team member tells you that a colleague keeps sending her late-night messages with comments about her looks. She is upset but is not sure she wants to complain. Write what you say to her and what you do in the next two days.',
    checklist: [
      'Listens without judgement and keeps the matter confidential',
      'Explains the Internal Committee and how to make a written complaint',
      'Does not investigate alone or confront the colleague outside the process',
    ] },

  // Code of Conduct and Business Ethics (4 activities): our standards,
  // gifts and conflicts of interest, and how to raise a concern.
  { id: 'act_conduct_01', courseId: 'crs_code_of_conduct', chapterId: 'chp_conduct_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Why We Have a Code of Conduct', minutes: 8,
    content: [
      'The Code of Conduct describes how we behave with colleagues, clients and partners. It applies to every employee, contractor and intern. It applies in the office, at client sites and online.',
      'Clients trust us with their systems and data. One dishonest act can damage that trust for the whole company. The Code helps each person make the right decision when there is pressure.',
      'The Code cannot list every situation. When you are not sure, ask if the action is legal and fair. Also ask if you would be comfortable if your manager or the client saw it.',
    ] },
  { id: 'act_conduct_02', courseId: 'crs_code_of_conduct', chapterId: 'chp_conduct_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Gifts and Conflicts of Interest', minutes: 5, durationSeconds: 15,
    keyPoints: [
      'Never offer or accept a bribe, in any form or amount.',
      'Accept only small gifts that the gifts policy allows, and declare them.',
      'A conflict of interest is when a personal interest can affect a work decision.',
      'Declare a possible conflict to your manager before you take the decision.',
    ] },
  { id: 'act_conduct_03', courseId: 'crs_code_of_conduct', chapterId: 'chp_conduct_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'How to Speak Up', minutes: 8,
    content: [
      'If you see a possible breach of the Code, report it. You can tell your manager, HR or the ethics helpline. You can report without your name if you prefer.',
      'Give facts: what happened, when, where and who was involved. You do not need full proof. The ethics team investigates and keeps your identity confidential.',
      'We do not allow retaliation against anyone who reports a concern in good faith. This is true even if the investigation finds no breach. A person who retaliates faces disciplinary action.',
    ] },
  { id: 'act_conduct_04', courseId: 'crs_code_of_conduct', chapterId: 'chp_conduct_2', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'Code of Conduct Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'A vendor offers you an expensive phone while a contract renewal is in progress. What do you do?', options: ['Accept it if nobody knows', 'Accept it and share it with the team', 'Politely decline and report the offer as the gifts policy says', 'Ask for the cash value instead'], answerIndex: 2 },
      { id: 'q2', text: 'What is a conflict of interest?', options: ['A personal interest that can affect a work decision', 'A technical disagreement between two teams', 'A change of scope requested by a client', 'A manager who rejects a leave request'], answerIndex: 0 },
      { id: 'q3', text: 'You report a concern in good faith, but the investigation finds no breach. What happens to you?', options: ['You get a warning letter', 'You pay for the investigation', 'You lose your annual bonus', 'Nothing bad; you are protected from retaliation'], answerIndex: 3 },
    ] },

  // Security Awareness: Phishing and Passwords (5 activities): spotting phishing,
  // strong passwords and MFA, and what to do after a mistake.
  { id: 'act_security_01', courseId: 'crs_security_awareness', chapterId: 'chp_security_1', order: 1, type: ACTIVITY_TYPES.VIDEO, title: 'How Phishing Works', minutes: 5, durationSeconds: 14,
    keyPoints: [
      'Phishing is a fake message that tries to steal data or money.',
      'It can arrive by email, SMS, WhatsApp or a phone call.',
      'Attackers copy real brands, banks and even your own managers.',
      'They create urgency so that you act before you think.',
    ] },
  { id: 'act_security_02', courseId: 'crs_security_awareness', chapterId: 'chp_security_1', order: 2, type: ACTIVITY_TYPES.LESSON, title: 'Signs of a Phishing Email', minutes: 10,
    content: [
      'Check the sender address, not only the display name. Look for small spelling changes in the domain, such as a zero in place of the letter o. An external email that claims to be from a colleague is a warning sign.',
      'Hold the mouse over a link before you click it. The real address shows in the corner of the window. Do not open unexpected attachments, especially files that ask you to enable macros.',
      'Be careful with urgent requests for money, gift cards, passwords or OTPs. A real manager or bank does not ask for an OTP. If you are not sure, confirm the request through a different channel, such as a phone call to a known number.',
    ] },
  { id: 'act_security_03', courseId: 'crs_security_awareness', chapterId: 'chp_security_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Passwords, Passphrases and MFA', minutes: 10,
    content: [
      'Length makes a password strong. A passphrase of four or more random words is long and easy to remember. Do not use names, birthdays or common patterns such as Password@123.',
      'Use a different password for every account. If one site leaks your password, attackers try it on other sites. A password manager that the company approves can store all your passwords safely.',
      'Multi-factor authentication (MFA) asks for a second proof after the password. This can be a code from an authenticator app or a push approval. Approve a push request only when you started the login yourself.',
    ] },
  { id: 'act_security_04', courseId: 'crs_security_awareness', chapterId: 'chp_security_3', order: 4, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Report a Suspicious Email', minutes: 15,
    prompt: 'You get an email from "IT Support" that asks you to log in through a link within one hour, or your mailbox will be closed. The sender domain is slightly different from the company domain. Write what you check, what you do, and the message you send to the security team.',
    checklist: [
      'Names the warning signs, such as the wrong domain and the false urgency',
      'Does not click the link or reply, and reports with the report button or to the security team',
      'Gives the security team the sender, the time and the subject of the email',
    ] },
  { id: 'act_security_05', courseId: 'crs_security_awareness', chapterId: 'chp_security_3', order: 5, type: ACTIVITY_TYPES.QUIZ, title: 'Security Awareness Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'Which of these is the strongest password?', options: ['Password@123', 'Mumbai2024!', 'A passphrase of four random words', 'Your name and your birth year'], answerIndex: 2 },
      { id: 'q2', text: 'What does multi-factor authentication add to a login?', options: ['A second proof, such as a code from an app', 'A longer password', 'A faster login', 'A backup of your files'], answerIndex: 0 },
      { id: 'q3', text: 'You clicked a phishing link and typed your password. What do you do first?', options: ['Wait to see if anything happens', 'Delete the email and forget it', 'Tell your manager next week', 'Change the password and report to the security team at once'], answerIndex: 3 },
    ] },

  // Data Privacy and Customer Data (5 activities): personal data, the DPDP Act 2023,
  // safe handling of client data in projects and what to do after a leak.
  { id: 'act_privacy_01', courseId: 'crs_data_privacy', chapterId: 'chp_privacy_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'What Is Personal Data', minutes: 8,
    content: [
      'Personal data is any data about a person who can be identified from it. Names, phone numbers, email addresses, Aadhaar and PAN numbers are personal data. Location data, device IDs and photos can also be personal data.',
      'The Digital Personal Data Protection Act 2023 (DPDP Act) is the Indian law for digital personal data. It calls the person the Data Principal. It calls the organisation that decides why and how data is processed the Data Fiduciary.',
      'A Data Processor processes data for a Data Fiduciary under a contract. In many client projects, our company is the processor and the client is the fiduciary. We must follow the client contract and use the data only as it allows.',
    ] },
  { id: 'act_privacy_02', courseId: 'crs_data_privacy', chapterId: 'chp_privacy_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Key Rules of the DPDP Act', minutes: 6, durationSeconds: 16,
    keyPoints: [
      'Process personal data only for a lawful purpose, usually with clear consent.',
      'Collect only the data that the purpose needs.',
      'Delete the data when the purpose is complete.',
      'Protect the data with reasonable security safeguards.',
    ] },
  { id: 'act_privacy_03', courseId: 'crs_data_privacy', chapterId: 'chp_privacy_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Handling Client Data in Projects', minutes: 10,
    content: [
      'Do not copy production data to your laptop, personal drive or a test system. Use masked or synthetic data for development and testing. If you need real data, get written approval and follow the client process.',
      'Give access only to people who need it for their work. Remove access when a person leaves the project. Do not share data through personal email, WhatsApp or public file links.',
      'Never put personal data in logs, screenshots or bug tickets. Mask values such as phone numbers and account numbers. Check your code for debug lines that print request bodies.',
    ] },
  { id: 'act_privacy_04', courseId: 'crs_data_privacy', chapterId: 'chp_privacy_2', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'Data Privacy Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'Under the DPDP Act 2023, who is the Data Principal?', options: ['The company that collects the data', 'The person the personal data is about', 'The cloud provider that stores the data', 'The government regulator'], answerIndex: 1 },
      { id: 'q2', text: 'You need test data for a client banking app. What is the safest choice?', options: ['A full copy of the production database', 'Real data that you delete after testing', 'A sample of real records sent by email', 'Masked or synthetic data'], answerIndex: 3 },
      { id: 'q3', text: 'Which of these is personal data?', options: ['The version number of a library', 'The total revenue of a company', 'A customer mobile number', 'The name of a server'], answerIndex: 2 },
    ] },
  { id: 'act_privacy_05', courseId: 'crs_data_privacy', chapterId: 'chp_privacy_2', order: 5, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Respond to a Data Leak', minutes: 20,
    prompt: 'You find a spreadsheet with 5,000 customer names and phone numbers in a shared folder that anyone with the link can open. The file belongs to a client project. Write the steps you take and who you inform.',
    checklist: [
      'Removes the public link at once without deleting the evidence',
      'Reports the incident at once to the project manager and the security or privacy team',
      'Explains that the client may need to inform the Data Protection Board and the affected people',
    ] },

  // React Fundamentals (12 activities): components and props, state and events,
  // effects and data loading, custom hooks and React 19 features.
  { id: 'act_react_01', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Components and JSX', minutes: 10,
    content: [
      'A React component is a JavaScript function that returns JSX. JSX looks like HTML, but it compiles to JavaScript calls. A component name must start with a capital letter.',
      'You build a screen from small components, such as Header, CourseCard and Footer. Each component does one job. You can reuse a component in many places.',
      'In JSX, curly braces hold JavaScript expressions. Use className in place of class. A component must return one root element, or a fragment written as <> and </>.',
    ] },
  { id: 'act_react_02', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Props: Passing Data Down', minutes: 6, durationSeconds: 15,
    keyPoints: [
      'A parent passes data to a child component through props.',
      'Props are read-only, so a child never changes its own props.',
      'Destructure props in the function signature for clear code.',
      'To change data, the parent passes a callback function as a prop.',
    ] },
  { id: 'act_react_03', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_1', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Lists, Keys and Conditional Rendering', minutes: 10,
    content: [
      'Use the array map method to render a list. Each item needs a key prop. The key must be stable and unique among its siblings, such as a database id.',
      'Do not use the array index as a key when items can be added, removed or sorted. React uses keys to match items between renders. A wrong key can show stale input values or wrong state.',
      'Use the && operator or a ternary to show content on a condition. Be careful with numbers: count && <List /> shows 0 when count is 0. Use count > 0 && <List /> in place.',
    ] },
  { id: 'act_react_04', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_2', order: 4, type: ACTIVITY_TYPES.LESSON, title: 'State with useState', minutes: 12,
    content: [
      'State is data that changes over time and changes what the component shows. The useState hook returns the current value and a setter function. Call hooks only at the top level of a component, not in loops or conditions.',
      'A setter call does not change the value at once. It asks React to render the component again with the new value. When the new value depends on the old value, pass an updater function, such as setCount(c => c + 1).',
      'Never change state objects or arrays directly. Create a new copy, for example [...items, newItem] or { ...user, name }. React compares references, so a changed original can stop the screen from updating.',
    ] },
  { id: 'act_react_05', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_2', order: 5, type: ACTIVITY_TYPES.VIDEO, title: 'Events and Controlled Inputs', minutes: 7, durationSeconds: 17,
    keyPoints: [
      'Pass a function to an event prop, such as onClick={handleClick}.',
      'Do not call the function in the prop, as in onClick={handleClick()}.',
      'A controlled input gets its value from state and updates it in onChange.',
      'Call event.preventDefault() when you handle a form submit yourself.',
    ] },
  { id: 'act_react_06', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_2', order: 6, type: ACTIVITY_TYPES.QUIZ, title: 'Props and State Check', minutes: 8,
    questions: [
      { id: 'q1', text: 'What happens when you call a state setter function?', options: ['The variable changes at once in the current render', 'React schedules a new render with the new value', 'The browser reloads the page', 'Nothing happens until you call render()'], answerIndex: 1 },
      { id: 'q2', text: 'Why is items.push(newItem) on a state array a problem?', options: ['It is a syntax error in JSX', 'It deletes the other items', 'The array reference stays the same, so React may not update the screen', 'It only works in class components'], answerIndex: 2 },
      { id: 'q3', text: 'A child component must change data that its parent owns. What is the correct way?', options: ['The parent passes a callback prop that the child calls', 'The child assigns a new value to its props', 'The child edits a global variable', 'The child calls useState on the parent state'], answerIndex: 0 },
    ] },
  { id: 'act_react_07', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_3', order: 7, type: ACTIVITY_TYPES.LESSON, title: 'Side Effects with useEffect', minutes: 12,
    content: [
      'useEffect runs code after React updates the screen. Use it to sync with systems outside React, such as a timer, a browser API or a network request. Do not use it to calculate values that you can calculate during render.',
      'The dependency array controls when the effect runs again. An empty array means only after the first render. List every value from the component that the effect reads.',
      'An effect can return a cleanup function. React calls it before the effect runs again and when the component is removed. In development, Strict Mode runs effects twice to help you find missing cleanup.',
    ] },
  { id: 'act_react_08', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_3', order: 8, type: ACTIVITY_TYPES.LESSON, title: 'Loading Data from an API', minutes: 12,
    content: [
      'A component that loads data usually keeps three pieces of state: the data, a loading flag and an error. Show a loading message first. Then show the data, an error message or an empty message.',
      'When the request depends on a prop, such as a course id, an old response can arrive after a new one. Use an ignore flag or an AbortController in the effect cleanup. This stops old responses from overwriting new data.',
      'For larger apps, a data library such as TanStack Query handles caching and retries for you. Keep the fetch code in a service file, not inside the component. This makes the component simple and easy to test.',
    ] },
  { id: 'act_react_09', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_3', order: 9, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Plan a Data-Loading Component', minutes: 25,
    prompt: 'You must build a TicketList component that shows open support tickets from GET /api/tickets?status=open. The status filter comes from a prop and can change. Describe how you load the data, which state you keep and how you handle each case on the screen.',
    checklist: [
      'Loads the data in an effect with the status in the dependency array and a cleanup or ignore flag',
      'Keeps separate state for the data, the loading flag and the error',
      'Shows a clear message for the loading, error and empty cases',
    ] },
  { id: 'act_react_10', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_4', order: 10, type: ACTIVITY_TYPES.LESSON, title: 'Custom Hooks', minutes: 10,
    content: [
      'A custom hook is a function whose name starts with use and that calls other hooks. It lets two components share logic, such as loading data or reading window size. Each component that calls the hook gets its own state.',
      'Move logic to a custom hook when the same effect and state appear in more than one component. Return only what the component needs, for example { data, isLoading, error }. Give the hook a clear name, such as useCourses.',
      'The rules of hooks also apply inside custom hooks. Call hooks only at the top level and only from components or other hooks. The ESLint plugin for React hooks checks these rules for you.',
    ] },
  { id: 'act_react_11', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_4', order: 11, type: ACTIVITY_TYPES.VIDEO, title: 'What Is New in React 19', minutes: 8, durationSeconds: 18,
    keyPoints: [
      'A form action can be an async function: <form action={saveCourse}>.',
      'useActionState returns the state, a wrapped action and a pending flag.',
      'useOptimistic shows the expected result while the request runs.',
      'Function components can take ref as a normal prop, without forwardRef.',
    ] },
  { id: 'act_react_12', courseId: 'crs_react_fundamentals', chapterId: 'chp_react_4', order: 12, type: ACTIVITY_TYPES.QUIZ, title: 'React Fundamentals Final Check', minutes: 10,
    questions: [
      { id: 'q1', text: 'Two components need the same data-loading logic. What is the best way to share it?', options: ['Copy the code into both components', 'Put the data in a global variable', 'Use a class component', 'Write a custom hook whose name starts with use'], answerIndex: 3 },
      { id: 'q2', text: 'In React 19, how can a function component receive a ref?', options: ['Only by wrapping it in forwardRef', 'As a normal prop named ref', 'Refs do not work with function components', 'Only through useContext'], answerIndex: 1 },
      { id: 'q3', text: 'What does the useEffect dependency array control?', options: ['When the effect runs again', 'The order of the hooks', 'Which props the component receives', 'How many times the component can render'], answerIndex: 0 },
    ] },

  // Building REST APIs with Node.js and Express (14 activities): REST and Express basics,
  // middleware, validation and errors, authentication, then testing and safe release.
  { id: 'act_node_01', courseId: 'crs_node_api', chapterId: 'chp_node_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'What Is a REST API', minutes: 10,
    content: [
      'A REST API exposes resources, such as users or orders, at URLs. Clients use HTTP methods to act on them. GET reads, POST creates, PUT or PATCH updates and DELETE removes.',
      'Use nouns in URLs, not verbs. Write /api/orders/42, not /api/getOrder?id=42. Use plural names for collections.',
      'The server answers with a status code and usually a JSON body. The status code tells the client the result before it reads the body. Each request carries all the data the server needs, so the server keeps no session state between requests.',
    ] },
  { id: 'act_node_02', courseId: 'crs_node_api', chapterId: 'chp_node_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Your First Express Server', minutes: 7, durationSeconds: 17,
    keyPoints: [
      'Create the app with const app = express().',
      'Add app.use(express.json()) to read JSON request bodies.',
      'Define a route with app.get(path, handler).',
      'Start the server with app.listen(port).',
    ] },
  { id: 'act_node_03', courseId: 'crs_node_api', chapterId: 'chp_node_1', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Routes, Parameters and Status Codes', minutes: 12,
    content: [
      'Route parameters are part of the path. In /users/:id, read the value with req.params.id. Query strings, such as ?page=2, are in req.query.',
      'Use express.Router() to group routes by resource. Put each router in its own file, such as routes/orders.js. Mount it with app.use("/api/orders", ordersRouter).',
      'Send correct status codes. Use 200 for a successful read, 201 for a created resource and 204 for a delete with no body. Use 400 for bad input, 404 when a resource does not exist and 500 for an unexpected server error.',
    ] },
  { id: 'act_node_04', courseId: 'crs_node_api', chapterId: 'chp_node_1', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'REST and Express Check', minutes: 7,
    questions: [
      { id: 'q1', text: 'Which status code fits a POST request that created a new resource?', options: ['200 OK', '204 No Content', '201 Created', '302 Found'], answerIndex: 2 },
      { id: 'q2', text: 'Which HTTP method reads data without changing it?', options: ['GET', 'POST', 'DELETE', 'PATCH'], answerIndex: 0 },
      { id: 'q3', text: 'In the Express route /users/:id, how do you read the id?', options: ['req.body.id', 'req.query.id', 'req.headers.id', 'req.params.id'], answerIndex: 3 },
    ] },
  { id: 'act_node_05', courseId: 'crs_node_api', chapterId: 'chp_node_2', order: 5, type: ACTIVITY_TYPES.LESSON, title: 'How Middleware Works', minutes: 10,
    content: [
      'Middleware is a function with the arguments req, res and next. Express runs middleware in the order you add it. Each function either sends a response or calls next() to pass control on.',
      'Use middleware for work that many routes share. Examples are logging, reading JSON, checking a token and adding security headers. Add it with app.use() for all routes, or pass it to one route.',
      'Order matters. Add body parsing before the routes that read req.body. Add the error handler last, after all routes.',
    ] },
  { id: 'act_node_06', courseId: 'crs_node_api', chapterId: 'chp_node_2', order: 6, type: ACTIVITY_TYPES.LESSON, title: 'Validating Request Input', minutes: 12,
    content: [
      'Never trust data from the client. Check the type, format and range of every field in req.body, req.params and req.query. Reject bad input before it reaches the database.',
      'A schema library, such as Zod or Joi, describes the expected shape in one place. Write a small middleware that validates the request against the schema. Use only the parsed, validated data in the handler.',
      'Return 400 Bad Request when validation fails. Include a clear message for each wrong field. Do not include stack traces or database details in the response.',
    ] },
  { id: 'act_node_07', courseId: 'crs_node_api', chapterId: 'chp_node_2', order: 7, type: ACTIVITY_TYPES.VIDEO, title: 'Central Error Handling', minutes: 7, durationSeconds: 18,
    keyPoints: [
      'An error handler is middleware with four arguments: err, req, res and next.',
      'Add it after all routes so that it catches errors from each of them.',
      'In Express 5, a rejected promise in a handler goes to the error handler.',
      'Log the full error on the server, but send a safe message to the client.',
    ] },
  { id: 'act_node_08', courseId: 'crs_node_api', chapterId: 'chp_node_2', order: 8, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Design an Error Response Format', minutes: 25,
    prompt: 'Your team has five Express services, and each one returns errors in a different shape. The frontend team cannot show clear messages. Write a proposal for one error response format and explain how the central error handler produces it.',
    checklist: [
      'Defines one JSON shape with an error code, a message and optional field details',
      'Maps validation, authentication, not-found and unexpected errors to correct status codes',
      'Hides stack traces and internal details from clients in production',
    ] },
  { id: 'act_node_09', courseId: 'crs_node_api', chapterId: 'chp_node_3', order: 9, type: ACTIVITY_TYPES.LESSON, title: 'Storing Passwords Safely', minutes: 10,
    content: [
      'Never store passwords in plain text or with reversible encryption. Store a slow, salted hash made with bcrypt or Argon2. When a user logs in, compare the password with the stored hash.',
      'A salt is a random value added to each password before hashing. It makes two equal passwords produce different hashes. Bcrypt creates and stores the salt for you.',
      'Return the same error message for a wrong email and a wrong password. This stops attackers from finding which emails have accounts. Add rate limiting to the login route to slow down guessing.',
    ] },
  { id: 'act_node_10', courseId: 'crs_node_api', chapterId: 'chp_node_3', order: 10, type: ACTIVITY_TYPES.VIDEO, title: 'Tokens with JWT', minutes: 8, durationSeconds: 18,
    keyPoints: [
      'After login, the server signs a JSON Web Token (JWT) and sends it to the client.',
      'The client sends the token in the Authorization header on each request.',
      'Middleware verifies the signature and the expiry before the route runs.',
      'The payload is encoded, not encrypted, so never put secrets in it.',
    ] },
  { id: 'act_node_11', courseId: 'crs_node_api', chapterId: 'chp_node_3', order: 11, type: ACTIVITY_TYPES.QUIZ, title: 'Authentication Check', minutes: 7,
    questions: [
      { id: 'q1', text: 'How should an API store user passwords?', options: ['In plain text in a protected table', 'Encrypted with a key kept in the code', 'Base64 encoded', 'As a slow, salted hash, for example with bcrypt'], answerIndex: 3 },
      { id: 'q2', text: 'A request has no token or an expired token. Which status code fits best?', options: ['401 Unauthorized', '403 Forbidden', '404 Not Found', '500 Internal Server Error'], answerIndex: 0 },
      { id: 'q3', text: 'Which statement about a JWT payload is true?', options: ['It is encrypted, so secrets are safe in it', 'The server never needs to check it', 'Anyone who has the token can read it', 'It can never expire'], answerIndex: 2 },
    ] },
  { id: 'act_node_12', courseId: 'crs_node_api', chapterId: 'chp_node_4', order: 12, type: ACTIVITY_TYPES.LESSON, title: 'Testing APIs with Supertest', minutes: 12,
    content: [
      'Export the Express app from app.js and call app.listen() in a separate server.js. Tests can then import the app without starting a real server. Supertest sends HTTP requests directly to the app.',
      'Write a test with a test runner such as Jest or Vitest. For example, await request(app).get("/api/orders/1").expect(200). Check the status code and the important fields in the body.',
      'Test the failure cases as well as the success case. Send bad input and expect 400. Send no token and expect 401, and ask for a missing id and expect 404.',
    ] },
  { id: 'act_node_13', courseId: 'crs_node_api', chapterId: 'chp_node_4', order: 13, type: ACTIVITY_TYPES.LESSON, title: 'Configuration, Logging and Security', minutes: 10,
    content: [
      'Keep secrets, such as database passwords and JWT keys, in environment variables. Never commit them to Git. Commit a .env.example file with the names but not the values.',
      'Use a structured logger, such as pino, in place of console.log. Log the request id, the route and the status code. Never log passwords, tokens or personal data.',
      'Add the helmet middleware for security headers. Allow only known origins with the cors middleware. Add rate limits to public and login routes.',
    ] },
  { id: 'act_node_14', courseId: 'crs_node_api', chapterId: 'chp_node_4', order: 14, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Review an Endpoint', minutes: 30,
    prompt: 'A colleague opens a pull request with a new POST /api/orders endpoint. The handler saves req.body directly to the database, has no tests and returns 200 for every result, including errors. Write your review comments and explain why each change is needed.',
    checklist: [
      'Asks for schema validation of the body and a 400 response for bad input',
      'Asks for correct status codes, such as 201 on create, and errors sent to the error handler',
      'Asks for Supertest tests for the success case and the failure cases',
    ] },

  // Git Workflow and Code Review (6 activities): branches, pull requests,
  // reviews and merge conflicts.
  { id: 'act_git_01', courseId: 'crs_git_workflow', chapterId: 'chp_git_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Branches and Commits', minutes: 10,
    content: [
      'A branch is a separate line of work. Create one branch for each task, such as feature/login-page or fix/invoice-total. Create and switch to it with git switch -c feature/login-page.',
      'Make small commits, and make each one do one thing. Write the commit message in the imperative mood, such as "Add password reset email". A good message says what changed and why.',
      'Pull the latest main branch often. Keep your branch short-lived, ideally a few days. Long-lived branches cause large, painful merge conflicts.',
    ] },
  { id: 'act_git_02', courseId: 'crs_git_workflow', chapterId: 'chp_git_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'A Feature Branch Workflow', minutes: 6, durationSeconds: 16,
    keyPoints: [
      'Start a new branch from the latest main branch.',
      'Commit small changes and push the branch to the remote.',
      'Open a pull request and ask for a review.',
      'Merge after approval and passing checks, then delete the branch.',
    ] },
  { id: 'act_git_03', courseId: 'crs_git_workflow', chapterId: 'chp_git_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Good Pull Requests and Reviews', minutes: 12,
    content: [
      'A good pull request is small and has one purpose. Its title says what it does. Its description explains why, links the ticket and says how to test it.',
      'As a reviewer, check correctness first, then security, tests and readability. Comment on the code, not the person. Ask questions when something is unclear, and mark small style points as optional.',
      'As an author, answer every comment. Push fixes as new commits so the reviewer can see the changes. Do not merge until you have approval and the automated checks pass.',
    ] },
  { id: 'act_git_04', courseId: 'crs_git_workflow', chapterId: 'chp_git_2', order: 4, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Review a Pull Request', minutes: 20,
    prompt: 'A teammate asks you to review a pull request with the title "fix". It changes 40 files, has no description and adds no tests. Write the review comment you post.',
    checklist: [
      'Stays respectful and specific about each problem',
      'Asks for a clear title, a description and a link to the ticket',
      'Asks to split the change into smaller pull requests or to add tests before approval',
    ] },
  { id: 'act_git_05', courseId: 'crs_git_workflow', chapterId: 'chp_git_3', order: 5, type: ACTIVITY_TYPES.LESSON, title: 'Resolving Merge Conflicts', minutes: 12,
    content: [
      'A conflict happens when two branches change the same lines of a file. Git stops and marks the file. It cannot decide which change to keep.',
      'Open the file and find the markers <<<<<<<, ======= and >>>>>>>. The text between them shows both versions. Edit the file to the correct final code and remove all markers.',
      'Run the tests after you resolve the conflict. Then stage the file with git add and continue the merge or rebase. If you are not sure about the other change, ask its author.',
    ] },
  { id: 'act_git_06', courseId: 'crs_git_workflow', chapterId: 'chp_git_3', order: 6, type: ACTIVITY_TYPES.QUIZ, title: 'Git Workflow Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'Which command creates a new branch and switches to it?', options: ['git branch -d feature/login', 'git switch -c feature/login', 'git merge feature/login', 'git push --force'], answerIndex: 1 },
      { id: 'q2', text: 'What do the markers <<<<<<< and >>>>>>> in a file show?', options: ['Lines that Git deleted', 'Comments from the reviewer', 'Files that are too large to merge', 'Both versions of lines that changed on both branches'], answerIndex: 3 },
      { id: 'q3', text: 'Why must you not force-push to a shared branch?', options: ['It can overwrite commits that teammates already pushed', 'It is slower than a normal push', 'It deletes your local repository', 'It turns off code review'], answerIndex: 0 },
    ] },

  // Using AI Assistants Safely at Work (5 activities): what AI tools do well,
  // keeping client data out of public tools and checking the output.
  { id: 'act_ai_01', courseId: 'crs_ai_at_work', chapterId: 'chp_ai_1', order: 1, type: ACTIVITY_TYPES.VIDEO, title: 'What AI Assistants Do Well', minutes: 5, durationSeconds: 15,
    keyPoints: [
      'AI assistants are good at drafts, summaries and explanations.',
      'They can also suggest code, tests and refactoring ideas.',
      'They can state wrong facts with full confidence.',
      'You stay responsible for everything you use from them.',
    ] },
  { id: 'act_ai_02', courseId: 'crs_ai_at_work', chapterId: 'chp_ai_1', order: 2, type: ACTIVITY_TYPES.LESSON, title: 'Keep Client Data Out of Public Tools', minutes: 10,
    content: [
      'Use only AI tools that the company approves. Public chatbots can store your prompts and may use them for training. Approved tools have contracts that protect our data.',
      'Never paste client source code, credentials, personal data or contract details into a public tool. This can break the client contract and the DPDP Act. If you are not sure whether data is confidential, treat it as confidential.',
      'Remove names and identifying details from a prompt when you can. Describe the problem in general terms in place of pasting real data. Check the client contract, because some clients do not allow any AI tools.',
    ] },
  { id: 'act_ai_03', courseId: 'crs_ai_at_work', chapterId: 'chp_ai_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Check Before You Trust', minutes: 10,
    content: [
      'AI tools can invent facts, sources, laws and APIs. This is called hallucination. Check every fact, number and reference against a trusted source.',
      'Review AI-generated code in the same way as code from a new colleague. Read it, run it and test it. Check for security problems and for library functions that do not exist.',
      'Follow the company rules on telling people that you used AI. Do not present AI output as checked work when you have not checked it. The final quality is your responsibility.',
    ] },
  { id: 'act_ai_04', courseId: 'crs_ai_at_work', chapterId: 'chp_ai_2', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'Safe AI Use Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'Which of these is a safe use of AI at work?', options: ['Paste client source code into a free public chatbot', 'Ask an approved company AI tool to explain a public error message', 'Upload a customer list to get a summary', 'Share an API key to debug a failed call'], answerIndex: 1 },
      { id: 'q2', text: 'An AI tool gives you a section number of an Indian law for a client document. What do you do?', options: ['Use it because AI tools know the law', 'Ask the AI tool if it is sure and accept the answer', 'Check the section in the official text of the law before you use it', 'Remove the number but keep the rest of the text'], answerIndex: 2 },
      { id: 'q3', text: 'Who is responsible for work that you produce with AI help?', options: ['The AI vendor', 'The IT team', 'Nobody, because the AI wrote it', 'You, the person who uses and submits it'], answerIndex: 3 },
    ] },
  { id: 'act_ai_05', courseId: 'crs_ai_at_work', chapterId: 'chp_ai_2', order: 5, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Write a Safe Prompt', minutes: 20,
    prompt: 'Your manager asks you to use the approved AI assistant to draft a status email to a banking client about a delayed release. Write the prompt you use and list the checks you make before you send the email.',
    checklist: [
      'Keeps client names, account data and other confidential details out of the prompt',
      'Gives clear context, tone and format in the prompt',
      'Checks the facts, dates and tone, and edits the draft before sending',
    ] },

  // Leading Your First Team (8 activities): moving from peer to team lead,
  // delegation, one-on-ones, goals and hard conversations.
  { id: 'act_team_01', courseId: 'crs_first_team', chapterId: 'chp_team_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Your New Role as a Team Lead', minutes: 10,
    content: [
      'As a team lead, you succeed when your team succeeds. Your main work is now to plan, unblock and support others. Your own technical output becomes a smaller part of the job.',
      'Your relationship with former peers changes. Talk openly about the change in your first meetings. Be fair and consistent, and do not give special treatment to old friends.',
      'Ask your manager what success looks like for you in the first three months. Agree how often you meet and what you report. Find a mentor who has led a team before.',
    ] },
  { id: 'act_team_02', courseId: 'crs_first_team', chapterId: 'chp_team_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Your First 30 Days', minutes: 6, durationSeconds: 16,
    keyPoints: [
      'Meet each team member alone in the first two weeks.',
      'Ask what works well, what does not and what they need from you.',
      'Listen and learn before you change processes.',
      'Share your plan and your expectations with the team.',
    ] },
  { id: 'act_team_03', courseId: 'crs_first_team', chapterId: 'chp_team_1', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Delegating Work', minutes: 10,
    content: [
      'New leads often keep too much work for themselves. This slows the team and stops people from growing. Delegate tasks that others can do, even if you can do them faster.',
      'When you delegate, make three things clear: the expected outcome, the deadline and the decisions the person can take alone. Match the task to the skill and growth goals of the person. Agree when you will check progress.',
      'Delegate the whole task, not only the boring parts. Do not take the task back at the first problem. Coach the person to solve it and give credit for the result.',
    ] },
  { id: 'act_team_04', courseId: 'crs_first_team', chapterId: 'chp_team_2', order: 4, type: ACTIVITY_TYPES.LESSON, title: 'Running One-on-Ones', minutes: 10,
    content: [
      'A one-on-one is a regular private meeting with each team member. Hold it every week or every two weeks, for about 30 minutes. Do not cancel it often, because it shows the person matters.',
      'The meeting belongs to the team member. Let them bring the topics first, such as blockers, career goals or concerns. Use it for coaching, not for a status report.',
      'Ask open questions, such as "What is slowing you down?" or "What do you want to learn next?". Write down the actions you both agree. Review them at the next meeting.',
    ] },
  { id: 'act_team_05', courseId: 'crs_first_team', chapterId: 'chp_team_2', order: 5, type: ACTIVITY_TYPES.LESSON, title: 'Setting Clear Goals', minutes: 10,
    content: [
      'Clear goals help people decide what to do without asking you every time. Use the SMART model: Specific, Measurable, Achievable, Relevant and Time-bound. "Improve quality" is vague, but "Reduce reopened bugs from 12 to 5 per sprint by March" is SMART.',
      'Link each personal goal to a team or client goal. People work better when they see why their work matters. Agree goals together, do not only assign them.',
      'Review progress regularly, not only at appraisal time. Change a goal when the project changes. Recognise progress as well as the final result.',
    ] },
  { id: 'act_team_06', courseId: 'crs_first_team', chapterId: 'chp_team_2', order: 6, type: ACTIVITY_TYPES.QUIZ, title: 'Team Lead Basics Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'What does SMART stand for in goal setting?', options: ['Simple, Measurable, Accurate, Realistic, Timely', 'Strategic, Managed, Agreed, Reviewed, Tracked', 'Specific, Measurable, Achievable, Relevant, Time-bound', 'Specific, Monitored, Assigned, Rated, Timed'], answerIndex: 2 },
      { id: 'q2', text: 'Whose meeting is a one-on-one mainly?', options: ['The team member', 'The client', 'The HR team', 'The project manager of another team'], answerIndex: 0 },
      { id: 'q3', text: 'What must you make clear when you delegate a task?', options: ['Only the deadline', 'Only who to ask for help', 'Nothing, because the person should work it out', 'The outcome, the deadline and the decisions the person can take'], answerIndex: 3 },
    ] },
  { id: 'act_team_07', courseId: 'crs_first_team', chapterId: 'chp_team_3', order: 7, type: ACTIVITY_TYPES.VIDEO, title: 'Handling Conflict in the Team', minutes: 7, durationSeconds: 17,
    keyPoints: [
      'Act early, because small conflicts grow when you ignore them.',
      'Talk to each person alone first to understand their view.',
      'Focus on the problem and the facts, not on personalities.',
      'Agree on next steps together and follow up in one week.',
    ] },
  { id: 'act_team_08', courseId: 'crs_first_team', chapterId: 'chp_team_3', order: 8, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Plan a Difficult Conversation', minutes: 25,
    prompt: 'A senior developer on your team missed four stand-ups and delivered two tasks late this sprint. The client noticed the delay. Plan the one-on-one conversation you will have with him: write how you open it, what you ask and what you agree.',
    checklist: [
      'Opens with specific facts and their impact, not labels about the person',
      'Asks open questions to understand the cause before deciding anything',
      'Ends with clear agreed actions and a follow-up date',
    ] },

  // Giving and Receiving Feedback (4 activities): the SBI model,
  // positive and corrective feedback, and receiving feedback well.
  { id: 'act_feedback_01', courseId: 'crs_feedback', chapterId: 'chp_feedback_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'The SBI Feedback Model', minutes: 10,
    content: [
      'SBI stands for Situation, Behaviour and Impact. First, name the situation: when and where it happened. Then describe the behaviour that you saw or heard, without judging it.',
      'Last, explain the impact of the behaviour on you, the team or the client. For example: "In the client demo on Tuesday, you skipped the test results. The client asked twice about quality."',
      'SBI keeps feedback factual and specific. It avoids labels such as "careless" or "lazy". After SBI, ask for the view of the other person and agree on next steps together.',
    ] },
  { id: 'act_feedback_02', courseId: 'crs_feedback', chapterId: 'chp_feedback_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Positive and Corrective Feedback', minutes: 5, durationSeconds: 14,
    keyPoints: [
      'Give feedback soon after the event, while the details are fresh.',
      'Give corrective feedback in private, and praise in public or private.',
      'Make positive feedback as specific as corrective feedback.',
      'Give feedback often, not only during appraisals.',
    ] },
  { id: 'act_feedback_03', courseId: 'crs_feedback', chapterId: 'chp_feedback_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'How to Receive Feedback', minutes: 8,
    content: [
      'Listen to the full message before you answer. Do not defend yourself or explain at once. Thank the person, because giving feedback takes effort.',
      'Ask questions to understand, such as "Can you give me an example?". Repeat the main point in your own words to check that you understood it. You do not have to agree on the spot.',
      'Take time to think about it. Decide what you will change and tell the person later. Ask for feedback regularly, so it becomes normal in your team.',
    ] },
  { id: 'act_feedback_04', courseId: 'crs_feedback', chapterId: 'chp_feedback_2', order: 4, type: ACTIVITY_TYPES.QUIZ, title: 'Feedback Skills Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'What does SBI stand for in the SBI feedback model?', options: ['Strength, Behaviour, Improvement', 'Summary, Background, Issue', 'Situation, Behaviour, Impact', 'Situation, Blame, Instruction'], answerIndex: 2 },
      { id: 'q2', text: 'Which sentence follows the SBI model?', options: ['You are always careless with your work.', 'In the Tuesday demo, you skipped the test results, and the client asked twice about quality.', 'Everyone thinks your demos are bad.', 'Please try to be better next time.'], answerIndex: 1 },
      { id: 'q3', text: 'You get feedback that you do not agree with. What do you do first?', options: ['Defend yourself at once', 'Ignore it', 'Complain to HR', 'Listen fully and ask questions to understand it'], answerIndex: 3 },
    ] },

  // Discovery Calls That Work (6 activities): preparing for a B2B IT services
  // discovery call, asking good questions, qualifying and following up.
  { id: 'act_discovery_01', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Research Before the Call', minutes: 10,
    content: [
      'A discovery call is the first deep conversation with a possible client. Its goal is to understand their problem and decide if we are a good fit. It is not a sales presentation.',
      'Before the call, study the company website, annual report and recent news. Check the LinkedIn profiles of the people on the call. Look for similar projects we delivered in the same industry.',
      'Write three to five questions you must answer in the call. Prepare one short example of how we helped a similar client. Confirm the time zone, the call link and who joins from our side.',
    ] },
  { id: 'act_discovery_02', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Setting the Call Agenda', minutes: 5, durationSeconds: 14,
    keyPoints: [
      'Share a short agenda before the call.',
      'Open by confirming the time available and the goal of the call.',
      'Let the client speak for most of the call.',
      'Leave the last five minutes to agree the next step.',
    ] },
  { id: 'act_discovery_03', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'Open Questions and Active Listening', minutes: 10,
    content: [
      'Open questions start with what, how or why. They make the client explain in their own words. For example: "How does your team release software today?"',
      'Closed questions get a yes or a no. Use them only to confirm facts. Ask one question at a time and wait for the full answer.',
      'Listen for pain points, numbers and deadlines. Repeat what you heard to confirm it, such as "So the main problem is slow month-end reports?". Take notes, because the follow-up email uses them.',
    ] },
  { id: 'act_discovery_04', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_2', order: 4, type: ACTIVITY_TYPES.LESSON, title: 'Qualifying the Opportunity', minutes: 10,
    content: [
      'Qualifying means deciding whether the opportunity is worth pursuing. A simple model is BANT: Budget, Authority, Need and Timeline. You do not need all four answers in the first call.',
      'Ask about the budget politely, for example "Do you have a budget range for this project?". Find out who takes the final decision and who else must agree. Understand what happens if they do nothing.',
      'Some opportunities are not a good fit. Examples are a very low budget, a scope we cannot deliver or no real need. Saying no early saves time for both sides.',
    ] },
  { id: 'act_discovery_05', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_3', order: 5, type: ACTIVITY_TYPES.QUIZ, title: 'Discovery Call Check', minutes: 6,
    questions: [
      { id: 'q1', text: 'What is the main goal of a discovery call?', options: ['To present all our services in detail', 'To understand the client problem and decide if we are a good fit', 'To agree the final price', 'To sign the contract'], answerIndex: 1 },
      { id: 'q2', text: 'Which of these is an open question?', options: ['Do you use AWS today?', 'Is your budget approved?', 'Can we start next month?', 'How does your team handle releases today?'], answerIndex: 3 },
      { id: 'q3', text: 'What does BANT stand for?', options: ['Budget, Authority, Need, Timeline', 'Business, Analysis, Negotiation, Terms', 'Benefit, Action, Next step, Target', 'Budget, Approval, Network, Tools'], answerIndex: 0 },
    ] },
  { id: 'act_discovery_06', courseId: 'crs_discovery_calls', chapterId: 'chp_discovery_3', order: 6, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Write the Follow-Up Email', minutes: 20,
    prompt: 'You had a discovery call with the IT head of a mid-size logistics company in Pune. They want to move an old on-premise order system to the cloud within nine months. Write the follow-up email that you send on the same day.',
    checklist: [
      'Summarises the problem, the goals and the limits that the client described',
      'Confirms the people involved, the budget range and the timeline discussed',
      'Proposes one clear next step with a date',
    ] },

  // Excel for Finance Reporting (8 activities): clean data, XLOOKUP, SUMIFS and GST
  // calculations, pivot tables and charts for finance reports.
  { id: 'act_excel_01', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_1', order: 1, type: ACTIVITY_TYPES.LESSON, title: 'Excel Tables and Clean Data', minutes: 10,
    content: [
      'Keep raw data in one block, with one header row and one record in each row. Do not leave blank rows or merged cells inside the data. Put each value type in its own column, such as date, department and amount.',
      'Convert the range to an Excel Table with Ctrl + T. A table grows when you add rows, so formulas and pivots include the new data. Structured references, such as Expenses[Amount], make formulas easier to read.',
      'Keep the raw data, the calculations and the report on separate sheets. Never type over the raw export. This makes it easy to refresh the report next month.',
    ] },
  { id: 'act_excel_02', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_1', order: 2, type: ACTIVITY_TYPES.VIDEO, title: 'Checking Data Quality', minutes: 6, durationSeconds: 16,
    keyPoints: [
      'Remove duplicate rows, but check them before you delete.',
      'Find numbers stored as text: they align left and SUM ignores them.',
      'Look for blanks and wrong dates with filters.',
      'Compare your total with the total in the source system.',
    ] },
  { id: 'act_excel_03', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_2', order: 3, type: ACTIVITY_TYPES.LESSON, title: 'XLOOKUP in Place of VLOOKUP', minutes: 12,
    content: [
      'XLOOKUP finds a value in one column and returns the matching value from another column. The basic form is =XLOOKUP(lookup_value, lookup_array, return_array). For example, =XLOOKUP(A2, Vendors[Code], Vendors[Name]) returns the vendor name.',
      'XLOOKUP uses an exact match by default. VLOOKUP uses an approximate match unless the last argument is FALSE. This VLOOKUP default causes many wrong numbers in reports.',
      'Use the fourth argument to set a value when there is no match, such as "Not found". XLOOKUP can look to the left, and it does not break when you insert columns. XLOOKUP is in Excel 2021 and Microsoft 365.',
    ] },
  { id: 'act_excel_04', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_2', order: 4, type: ACTIVITY_TYPES.LESSON, title: 'SUMIFS and GST Calculations', minutes: 12,
    content: [
      'SUMIFS adds values that meet one or more conditions. The sum range comes first, then each pair of criteria range and criteria. For example, =SUMIFS(Expenses[Amount], Expenses[Dept], "Sales", Expenses[Month], "Apr") adds April sales expenses.',
      'GST is calculated on the taxable value. For an 18% rate, GST = taxable value x 18%. For a sale inside one state, this is split equally into CGST and SGST; for a sale between states, it is charged as IGST.',
      'To find the taxable value from a total that includes GST, divide by 1 plus the rate. For example, 11,800 / 1.18 = 10,000. Use ROUND to two decimals so that totals match the invoices.',
    ] },
  { id: 'act_excel_05', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_2', order: 5, type: ACTIVITY_TYPES.QUIZ, title: 'Formulas Check', minutes: 8,
    questions: [
      { id: 'q1', text: 'Which match type does XLOOKUP use by default?', options: ['Approximate match', 'Wildcard match', 'Exact match', 'Next larger item'], answerIndex: 2 },
      { id: 'q2', text: 'An invoice total is 11,800, including 18% GST. What is the taxable value?', options: ['9,676', '10,000', '11,800', '2,124'], answerIndex: 1 },
      { id: 'q3', text: 'Which formula adds column C where column A is "Travel" and column B is "Q1"?', options: ['=SUMIF(C:C, A:A, "Travel")', '=SUM(C:C)', '=COUNTIFS(A:A, "Travel", B:B, "Q1")', '=SUMIFS(C:C, A:A, "Travel", B:B, "Q1")'], answerIndex: 3 },
    ] },
  { id: 'act_excel_06', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_3', order: 6, type: ACTIVITY_TYPES.VIDEO, title: 'Building a Pivot Table', minutes: 8, durationSeconds: 18,
    keyPoints: [
      'Click inside the table and choose Insert, then PivotTable.',
      'Drag Department to Rows, Month to Columns and Amount to Values.',
      'Check that Values shows Sum, not Count.',
      'Refresh the pivot table after the source data changes.',
    ] },
  { id: 'act_excel_07', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_3', order: 7, type: ACTIVITY_TYPES.LESSON, title: 'Choosing the Right Chart', minutes: 8,
    content: [
      'Pick the chart for the question you answer. Use a line chart to show a trend over time, such as monthly revenue. Use a bar or column chart to compare categories, such as cost by department.',
      'Avoid 3D charts and pie charts with many slices. They make values hard to compare. Start the value axis at zero for bar and column charts.',
      'Give each chart a title that states the message, such as "Travel cost rose 20% in Q2". Label the units, such as INR lakh. Check the chart totals against the report table.',
    ] },
  { id: 'act_excel_08', courseId: 'crs_excel_reporting', chapterId: 'chp_excel_3', order: 8, type: ACTIVITY_TYPES.ASSIGNMENT, title: 'Build a Monthly Expense Report', minutes: 30,
    prompt: 'Finance asks you for a monthly report of travel expenses by department. You receive an export of 2,000 rows with dates, departments, amounts and GST. Describe the steps you follow, from the raw data to the final chart.',
    checklist: [
      'Checks and cleans the data first, such as blanks, duplicates and numbers stored as text',
      'Uses a pivot table or SUMIFS to total the expenses by department and month',
      'Picks a fitting chart and checks the totals against the source data',
    ] },
];

// The names of the tables in localStorage. The "v2" tables hold the builder fields.
const CHAPTERS_TABLE = 'courseChapters.v2';
const ACTIVITIES_TABLE = 'courseActivities.v2';

// "export" lets the services import the arrays: the saved tables, or the seed rows the first time.
// Every seed activity gets an empty materials list, so every row has the same fields.
export const courseChapters = loadTable(CHAPTERS_TABLE, SEED_CHAPTERS.map((row) => ({ ...row, description: '' })));
export const courseActivities = loadTable(ACTIVITIES_TABLE, SEED_ACTIVITIES.map((row) => ({ ...row, materials: [] })));

/** Save both tables after the course builder changed them. */
export function saveCourseContent() {
  saveTable(CHAPTERS_TABLE, courseChapters);
  saveTable(ACTIVITIES_TABLE, courseActivities);
}

/**
 * Migration (runs on every load, changes data only once): give each demo course its final
 * assessment chapter, final quiz and final assignment. The new rows go after the last activity,
 * so the ids and the order of the earlier activities stay the same and saved progress still fits.
 * The course's lessonCount then follows its activity count.
 */
function addFinalAssessments() {
  // Did this run change anything? Save only then.
  let changed = false;
  for (const entry of FINAL_ASSESSMENTS) {
    // A course the builder deleted, or one that already has its final chapter: skip it.
    const course = courses.find((candidate) => candidate.id === entry.courseId);
    if (!course || courseChapters.some((chapter) => chapter.courseId === entry.courseId && chapter.isFinal)) continue;
    // The last chapter order and the last activity order of the course.
    const lastChapter = Math.max(0, ...courseChapters.filter((chapter) => chapter.courseId === entry.courseId).map((chapter) => chapter.order));
    const own = courseActivities.filter((activity) => activity.courseId === entry.courseId);
    const lastOrder = Math.max(0, ...own.map((activity) => activity.order));
    // The chapter and the two activities, unless an activity id is already there.
    const rows = finalRowsOf(entry, lastOrder);
    courseChapters.push({ ...rows.chapter, order: lastChapter + 1 });
    for (const activity of rows.activities) if (!courseActivities.some((row) => row.id === activity.id)) courseActivities.push(activity);
    // lessonCount = every activity of the course (progress = done / lessonCount).
    course.lessonCount = courseActivities.filter((activity) => activity.courseId === entry.courseId).length;
    changed = true;
  }
  if (changed) {
    saveCourseContent();
    saveCourses();
  }
}

// Run the migration once when this module first loads.
addFinalAssessments();
