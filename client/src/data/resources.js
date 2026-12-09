// Fixed values: where a resource lives, its status, and its type.
import { RESOURCE_SOURCES, RESOURCE_STATUS, RESOURCE_TYPES } from '@/constants/resources';

/**
 * Mock "resources" table: the learning resources the L&D team picked.
 *
 * Every row here is a LINK to another website (freeCodeCamp, Udemy, MDN,
 * GeeksforGeeks, Coursera and more). The storage fields (fileName,
 * storageBucket, storagePath, mimeType, fileSize) are null. They are filled
 * only for files kept in SkillForge's own storage, which needs Supabase
 * Storage (Phase 2). No file data is ever kept in these objects.
 *
 * departmentIds: [] means "everyone". Otherwise only those departments
 * (plus trainers and admins) see the resource.
 * The exact rule is in canViewResource() in src/services/resourceService.js:
 * an admin sees every resource, the person who added a resource always sees
 * it, and a manager also sees the departments of their team.
 *
 * Every link was checked on 2026-12-06. Websites change, so a link can break
 * later: an admin then edits or removes it.
 *
 * The fields that each record below sets (explained once here):
 * id:            a unique key. The "res_" start shows that it is a resource id.
 * title:         the name the resource card shows.
 * description:   one or two sentences about what you learn.
 * resourceType:  one of RESOURCE_TYPES (video course, online course, documentation, article).
 * url:           the full https link to the other website.
 * provider:      the name of the website or organization that made it.
 * topicId:       one of RESOURCE_TOPICS in src/constants/resources.js (the filter uses it).
 * departmentIds: who may see it (see above). Left out: everyone.
 * uploadedById:  who added it. Left out: the admin.
 * uploadedAt:    when it was added. The list shows the newest first.
 * The other fields are the same for every curated link, so curatedLink() fills them.
 */

// Take the four link types out of RESOURCE_TYPES, so the records can write
// VIDEO_COURSE and not RESOURCE_TYPES.VIDEO_COURSE.
const { VIDEO_COURSE, ONLINE_COURSE, DOCUMENTATION, ARTICLE } = RESOURCE_TYPES;

// Short names for the two users who added the curated links.
// The demo admin (Priya Nair) added the company-wide and non-technical links.
const ADMIN = 'usr_admin_01';
// The demo trainer (Asha Verma) added most of the technical links.
const TRAINER = 'usr_trainer_01';

// Short names for the department ids in src/data/departments.js.
// A typo in one of these names is an error, but a typo in a string is not.
const ENGINEERING = 'dep_engineering';
const PEOPLE = 'dep_people';
const SALES = 'dep_sales';
const FINANCE = 'dep_finance';
const OPERATIONS = 'dep_operations';

/** Fill the fields that every curated link has in common. */
// The parameter destructures the object it gets:
// departmentIds defaults to [] (everyone), uploadedById defaults to the admin,
// and "...fields" collects every other field (id, title, url and more).
function curatedLink({ departmentIds = [], uploadedById = ADMIN, ...fields }) {
  // Return one full resource row with every column of the table.
  return {
    // Every curated row is a link to another website.
    source: RESOURCE_SOURCES.LINK,
    // The departments that may see it (an empty array means everyone).
    departmentIds,
    // The five storage fields are only for uploaded files, so they are null here.
    fileName: null,
    storageBucket: null,
    storagePath: null,
    mimeType: null,
    fileSize: null,
    // Every curated link shows at once.
    status: RESOURCE_STATUS.PUBLISHED,
    // The first version of the resource.
    version: 1,
    // Who added it.
    uploadedById,
    // Copy the fields of the record last, so they fill in the rest of the row.
    ...fields,
  };
}

// "export" lets resourceService import the array. Each curatedLink() call makes one row.
// The groups follow the topics, in the same order as RESOURCE_TOPICS.
export const resources = [
  // Software engineering: video courses on YouTube (freeCodeCamp)
  // res_001: JavaScript basics video, for Engineering.
  curatedLink({
    id: 'res_001',
    title: 'Learn JavaScript: Full Course for Beginners',
    description: 'freeCodeCamp’s complete beginner course on the JavaScript language, from the first variable onwards.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=PkZNo7MFNFg',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-01T09:00:00.000Z',
  }),
  // res_002: React video, the library this app uses, for Engineering.
  curatedLink({
    id: 'res_002',
    title: 'React Course: Beginner’s Tutorial for React',
    description: 'Build user interfaces with React components, props and state. The library this app is built with.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=bMknfKXIFA8',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-02T09:00:00.000Z',
  }),
  // res_003: Node.js and Express video, the Phase 2 stack, for Engineering.
  curatedLink({
    id: 'res_003',
    title: 'Node.js and Express.js: Full Course',
    description: 'Server-side JavaScript with Node.js and REST APIs with Express. The stack of SkillForge Phase 2.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=Oe421EPjeBE',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-03T09:00:00.000Z',
  }),
  // res_004: TypeScript video, for Engineering.
  curatedLink({
    id: 'res_004',
    title: 'Learn TypeScript: Full Tutorial',
    description: 'Add types to JavaScript to find mistakes before the code runs.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=30LWjhZzg50',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-04T09:00:00.000Z',
  }),
  // res_005: Git and GitHub video, for Engineering.
  curatedLink({
    id: 'res_005',
    title: 'Git and GitHub for Beginners: Crash Course',
    description: 'Commits, branches, pull requests and GitHub, the version control workflow every team uses.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=RGOj5yH7evk',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-05T09:00:00.000Z',
  }),
  // res_006: Docker video, for Engineering.
  curatedLink({
    id: 'res_006',
    title: 'Docker Tutorial for Beginners: A Full DevOps Course',
    description: 'Package and run applications in containers, a first step into DevOps.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=fqMOX6JJhGo',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-06T09:00:00.000Z',
  }),
  // res_007: SQL video. Shared by two departments: Engineering and Finance.
  curatedLink({
    id: 'res_007',
    title: 'SQL Tutorial: Full Database Course for Beginners',
    description: 'Create tables and query data with SQL. Useful for engineers and for analysts who work with reports.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING, FINANCE],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-07T09:00:00.000Z',
  }),
  // res_008: Python video, for Engineering.
  curatedLink({
    id: 'res_008',
    title: 'Learn Python: Full Course for Beginners',
    description: 'Python from the start: a popular first language for automation, data work and AI.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-08T09:00:00.000Z',
  }),

  // Software engineering: online courses
  // res_009: Web development bootcamp on Udemy, for Engineering.
  curatedLink({
    id: 'res_009',
    title: 'The Web Developer Bootcamp',
    description: 'Colt Steele’s long bootcamp course: HTML, CSS, JavaScript, Node, Express and databases. A paid course.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.udemy.com/course/the-web-developer-bootcamp/',
    provider: 'Udemy',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-09T09:00:00.000Z',
  }),
  // res_010: React course on Udemy, for Engineering.
  curatedLink({
    id: 'res_010',
    title: 'React: The Complete Guide (incl. Next.js, Redux)',
    description: 'Maximilian Schwarzmüller’s in-depth React course, from the basics to Next.js. A paid course.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.udemy.com/course/react-the-complete-guide-incl-redux/',
    provider: 'Udemy',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-10T09:00:00.000Z',
  }),
  // res_011: The free freeCodeCamp curriculum, for Engineering.
  curatedLink({
    id: 'res_011',
    title: 'freeCodeCamp Learning Curriculum',
    description: 'Free, self-paced lessons with coding exercises in the browser, from web design to back-end development.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.freecodecamp.org/learn',
    provider: 'freeCodeCamp',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-11T09:00:00.000Z',
  }),

  // Software engineering: documentation and articles
  // res_012: MDN web development guide, for Engineering.
  curatedLink({
    id: 'res_012',
    title: 'Learn Web Development',
    description: 'MDN’s structured guide to HTML, CSS and JavaScript, written by the people who document the web platform.',
    resourceType: DOCUMENTATION,
    url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development',
    provider: 'MDN Web Docs',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-12T09:00:00.000Z',
  }),
  // res_013: MDN JavaScript guide, for Engineering.
  curatedLink({
    id: 'res_013',
    title: 'JavaScript Guide',
    description: 'The MDN reference guide to JavaScript: syntax, functions, objects, promises and modules.',
    resourceType: DOCUMENTATION,
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
    provider: 'MDN Web Docs',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-13T09:00:00.000Z',
  }),
  // res_014: MDN page about HTTP, for Engineering.
  curatedLink({
    id: 'res_014',
    title: 'An Overview of HTTP',
    description: 'How browsers and servers talk: requests, responses, methods and status codes.',
    resourceType: DOCUMENTATION,
    url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview',
    provider: 'MDN Web Docs',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-14T09:00:00.000Z',
  }),
  // res_015: MDN page about accessibility, for Engineering.
  curatedLink({
    id: 'res_015',
    title: 'Accessibility',
    description: 'Build pages that work for everyone, including people who use a keyboard or a screen reader.',
    resourceType: DOCUMENTATION,
    url: 'https://developer.mozilla.org/en-US/docs/Web/Accessibility',
    provider: 'MDN Web Docs',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-15T09:00:00.000Z',
  }),
  // res_016: The official React docs, for Engineering.
  curatedLink({
    id: 'res_016',
    title: 'Learn React',
    description: 'The official React documentation, with interactive examples for components, state and effects.',
    resourceType: DOCUMENTATION,
    url: 'https://react.dev/learn',
    provider: 'React',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-16T09:00:00.000Z',
  }),
  // res_017: Data structures and algorithms articles, for Engineering.
  curatedLink({
    id: 'res_017',
    title: 'Data Structures and Algorithms Tutorial',
    description: 'Arrays, linked lists, trees, sorting and searching, with examples in several languages.',
    resourceType: ARTICLE,
    url: 'https://www.geeksforgeeks.org/dsa/dsa-tutorial-learn-data-structures-and-algorithms/',
    provider: 'GeeksforGeeks',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-17T09:00:00.000Z',
  }),
  // res_018: REST API article, the style of the SkillForge API, for Engineering.
  curatedLink({
    id: 'res_018',
    title: 'REST API Introduction',
    description: 'What a REST API is and how its methods and status codes work. The style of the SkillForge API.',
    resourceType: ARTICLE,
    url: 'https://www.geeksforgeeks.org/node-js/rest-api-introduction/',
    provider: 'GeeksforGeeks',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-18T09:00:00.000Z',
  }),
  // res_019: SQL articles, for Engineering and Finance.
  curatedLink({
    id: 'res_019',
    title: 'SQL Tutorial',
    description: 'A written SQL reference with examples: SELECT, JOIN, GROUP BY and more.',
    resourceType: ARTICLE,
    url: 'https://www.geeksforgeeks.org/sql/sql-tutorial/',
    provider: 'GeeksforGeeks',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING, FINANCE],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-19T09:00:00.000Z',
  }),
  // res_020: Git articles, for Engineering.
  curatedLink({
    id: 'res_020',
    title: 'Git Tutorial',
    description: 'A written Git guide to read next to the video course: commands, branches and merging.',
    resourceType: ARTICLE,
    url: 'https://www.geeksforgeeks.org/git/git-tutorial/',
    provider: 'GeeksforGeeks',
    topicId: 'software-engineering',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-20T09:00:00.000Z',
  }),

  // AI and data
  // res_021: AI course for every role. No departmentIds, so everyone sees it.
  curatedLink({
    id: 'res_021',
    title: 'AI For Everyone',
    description: 'Andrew Ng’s non-technical course on what AI can and cannot do, for every role in the company.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/learn/ai-for-everyone',
    provider: 'Coursera',
    topicId: 'ai-data',
    uploadedAt: '2026-11-21T09:00:00.000Z',
  }),
  // res_022: Generative AI course for everyone.
  curatedLink({
    id: 'res_022',
    title: 'Introduction to Generative AI',
    description: 'A short course from Google on what generative AI is and how it is used.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.skills.google/course_templates/536',
    provider: 'Google Skills',
    topicId: 'ai-data',
    uploadedAt: '2026-11-22T09:00:00.000Z',
  }),
  // res_023: Prompt writing guide for everyone.
  curatedLink({
    id: 'res_023',
    title: 'Prompt Engineering Guide',
    description: 'How to write clear instructions for AI assistants, with techniques and examples.',
    resourceType: DOCUMENTATION,
    url: 'https://www.promptingguide.ai/',
    provider: 'Prompt Engineering Guide',
    topicId: 'ai-data',
    uploadedAt: '2026-11-23T09:00:00.000Z',
  }),
  // res_024: Machine learning video for everyone.
  curatedLink({
    id: 'res_024',
    title: 'Machine Learning for Everybody: Full Course',
    description: 'The main machine learning ideas explained for beginners, with Python examples.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=i_LwzRVP7bg',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'ai-data',
    uploadedAt: '2026-11-24T09:00:00.000Z',
  }),
  // res_025: Data science video, for Engineering and Finance.
  curatedLink({
    id: 'res_025',
    title: 'Learn Data Science: Full Course for Beginners',
    description: 'Collect, clean and analyse data, and present what it shows.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=ua-CiDNNj30',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'ai-data',
    departmentIds: [ENGINEERING, FINANCE],
    uploadedAt: '2026-11-25T09:00:00.000Z',
  }),

  // Security and compliance
  // res_026: Phishing quiz for everyone (security awareness).
  curatedLink({
    id: 'res_026',
    title: 'Phishing Quiz',
    description: 'An interactive quiz from Google: can you tell a real email from a phishing email?',
    resourceType: ONLINE_COURSE,
    url: 'https://phishingquiz.withgoogle.com/',
    provider: 'Google',
    topicId: 'security',
    uploadedAt: '2026-11-26T09:00:00.000Z',
  }),
  // res_027: How to report phishing, for everyone.
  curatedLink({
    id: 'res_027',
    title: 'Recognize and Report Phishing',
    description: 'The signs of a phishing message and what to do when you get one, from the US cybersecurity agency CISA.',
    resourceType: ARTICLE,
    url: 'https://www.cisa.gov/secure-our-world/recognize-and-report-phishing',
    provider: 'CISA',
    topicId: 'security',
    uploadedAt: '2026-11-27T09:00:00.000Z',
  }),
  // res_028: Online safety tips, for everyone.
  curatedLink({
    id: 'res_028',
    title: 'Top Tips for Staying Secure Online',
    description: 'Simple steps for strong passwords, two-step verification and safe devices, from the UK NCSC.',
    resourceType: ARTICLE,
    url: 'https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online',
    provider: 'NCSC',
    topicId: 'security',
    uploadedAt: '2026-11-28T09:00:00.000Z',
  }),
  // res_029: OWASP list of web security risks, for Engineering.
  curatedLink({
    id: 'res_029',
    title: 'OWASP Top Ten',
    description: 'The ten most critical security risks to web applications. Required reading for every developer.',
    resourceType: DOCUMENTATION,
    url: 'https://owasp.org/projects/top-ten',
    provider: 'OWASP',
    topicId: 'security',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-29T09:00:00.000Z',
  }),
  // res_030: Ethical hacking video, for Engineering.
  curatedLink({
    id: 'res_030',
    title: 'Full Ethical Hacking Course: Network Penetration Testing for Beginners',
    description: 'How attackers test networks, so engineers can defend them.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=3Kq1MIfTWCE',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'security',
    departmentIds: [ENGINEERING],
    uploadedById: TRAINER,
    uploadedAt: '2026-11-30T09:00:00.000Z',
  }),

  // HR and company policies
  // res_031: HR course, only for People and Culture.
  curatedLink({
    id: 'res_031',
    title: 'Human Resource Management: HR for People Managers',
    description: 'A course series on hiring, performance, pay and talent, for the People and Culture team.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/specializations/human-resource-management',
    provider: 'Coursera',
    topicId: 'hr-policies',
    departmentIds: [PEOPLE],
    uploadedAt: '2026-12-01T09:00:00.000Z',
  }),

  // Leadership and management
  // res_032: Leadership course for everyone.
  curatedLink({
    id: 'res_032',
    title: 'Inspiring and Motivating Individuals',
    description: 'How good managers motivate people and teams. From the University of Michigan.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/learn/motivate-people-teams',
    provider: 'Coursera',
    topicId: 'leadership',
    uploadedAt: '2026-12-01T10:00:00.000Z',
  }),
  // res_033: Leadership skills course for everyone.
  curatedLink({
    id: 'res_033',
    title: 'Leadership: Practical Leadership Skills',
    description: 'Chris Croft’s practical course on leading a team: delegation, feedback and motivation. A paid course.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.udemy.com/course/practical-leadership/',
    provider: 'Udemy',
    topicId: 'leadership',
    uploadedAt: '2026-12-01T11:00:00.000Z',
  }),

  // Sales and customer skills
  // res_034: Inbound sales course, only for Sales.
  curatedLink({
    id: 'res_034',
    title: 'Inbound Sales',
    description: 'HubSpot Academy’s course on a buyer-first sales process: find, connect with and advise customers.',
    resourceType: ONLINE_COURSE,
    url: 'https://academy.hubspot.com/courses/inbound-sales',
    provider: 'HubSpot Academy',
    topicId: 'sales',
    departmentIds: [SALES],
    uploadedAt: '2026-12-02T09:00:00.000Z',
  }),
  // res_035: Negotiation course, only for Sales.
  curatedLink({
    id: 'res_035',
    title: 'Successful Negotiation: Essential Strategies and Skills',
    description: 'Prepare for a negotiation, make offers and close the deal. From the University of Michigan.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/learn/negotiation-skills',
    provider: 'Coursera',
    topicId: 'sales',
    departmentIds: [SALES],
    uploadedAt: '2026-12-02T10:00:00.000Z',
  }),

  // Finance and operations
  // res_036: Accounting course, only for Finance.
  curatedLink({
    id: 'res_036',
    title: 'Accounting and Financial Statements',
    description: 'Balance sheets, income statements and cash flow, explained step by step by Khan Academy.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.khanacademy.org/economics-finance-domain/core-finance/accounting-and-financial-stateme',
    provider: 'Khan Academy',
    topicId: 'finance-operations',
    departmentIds: [FINANCE],
    uploadedAt: '2026-12-03T09:00:00.000Z',
  }),
  // res_037: Excel video, for Finance and Operations.
  curatedLink({
    id: 'res_037',
    title: 'Microsoft Excel Tutorial for Beginners: Full Course',
    description: 'Formulas, functions, charts and pivot tables in Excel.',
    resourceType: VIDEO_COURSE,
    url: 'https://www.youtube.com/watch?v=Vl0H-qTclOg',
    provider: 'freeCodeCamp on YouTube',
    topicId: 'finance-operations',
    departmentIds: [FINANCE, OPERATIONS],
    uploadedAt: '2026-12-03T10:00:00.000Z',
  }),
  // res_038: Project management course, only for Operations.
  curatedLink({
    id: 'res_038',
    title: 'Google Project Management Professional Certificate',
    description: 'Plan, run and close projects, including Agile and Scrum. A course series from Google.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/professional-certificates/google-project-management',
    provider: 'Coursera',
    topicId: 'finance-operations',
    departmentIds: [OPERATIONS],
    uploadedAt: '2026-12-04T09:00:00.000Z',
  }),
  // res_039: Supply chain course, only for Operations.
  curatedLink({
    id: 'res_039',
    title: 'Supply Chain Management',
    description: 'Logistics, operations and planning across a supply chain. A course series from Rutgers University.',
    resourceType: ONLINE_COURSE,
    url: 'https://www.coursera.org/specializations/supply-chain-management',
    provider: 'Coursera',
    topicId: 'finance-operations',
    departmentIds: [OPERATIONS],
    uploadedAt: '2026-12-04T10:00:00.000Z',
  }),
];
