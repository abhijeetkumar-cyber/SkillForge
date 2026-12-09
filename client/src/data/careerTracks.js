// The level names and role groups, so each row uses constants and not typed strings.
import { PATH_STAGES, TRACK_CATEGORIES } from '@/constants/learningPaths';

/**
 * Mock "career tracks" table: one learning path for each role a fresher can join
 * in an IT services company. The snake game shows one track as a board of apples.
 *
 * Level 1 (onboarding) is not listed here: the service adds the same onboarding
 * courses to the front of every track. Each track then lists its own course ids
 * (from src/data/pathCourses.js) for levels 2 to 5, in the order the learner takes them.
 *
 * The fields (the same in every row):
 * id:          a unique key. The "trk_" start shows that it is a track id.
 * name:        the role the learner becomes at the end of the path.
 * startTitle:  the job title on the first day.
 * categoryId:  one of TRACK_CATEGORIES, for the tabs of the path explorer.
 * icon:        the name of the icon the interface shows (mapped to lucide-react in the UI).
 * summary:     one sentence about the role.
 * stages:      the course ids of each level, in order.
 */
export const careerTracks = [
  // Software engineering.
  {
    id: 'trk_full_stack',
    name: 'Full Stack Developer',
    startTitle: 'Trainee Software Engineer',
    categoryId: TRACK_CATEGORIES.ENGINEERING,
    icon: 'layers',
    summary: 'Builds complete web apps: the screens users see, the API behind them and the database.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['fs_html', 'fs_css', 'fs_js', 'sk_git'],
      [PATH_STAGES.CORE]: ['fs_js_adv', 'fs_tailwind', 'fs_react', 'fs_react_adv', 'fs_node', 'sk_sql'],
      [PATH_STAGES.ADVANCED]: ['fs_postgres_prisma', 'fs_auth', 'fs_testing', 'fs_typescript', 'sk_docker', 'fs_cicd_deploy'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'fs_capstone'],
    },
  },
  {
    id: 'trk_frontend',
    name: 'Frontend Developer',
    startTitle: 'Trainee Frontend Developer',
    categoryId: TRACK_CATEGORIES.ENGINEERING,
    icon: 'monitor',
    summary: 'Turns designs into fast, accessible screens that work on every device.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['fs_html', 'fs_css', 'fs_js', 'sk_git'],
      [PATH_STAGES.CORE]: ['fs_js_adv', 'fs_tailwind', 'fs_react', 'fs_react_adv', 'fe_a11y'],
      [PATH_STAGES.ADVANCED]: ['fs_typescript', 'fs_testing', 'fe_performance', 'fe_nextjs'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'fe_capstone'],
    },
  },
  {
    id: 'trk_java_backend',
    name: 'Java Backend Developer',
    startTitle: 'Trainee Java Developer',
    categoryId: TRACK_CATEGORIES.ENGINEERING,
    icon: 'server',
    summary: 'Builds the secure APIs and services that enterprise clients run on.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['jv_core', 'jv_collections', 'sk_git', 'sk_sql'],
      [PATH_STAGES.CORE]: ['jv_jpa', 'jv_spring_boot', 'jv_rest', 'jv_testing'],
      [PATH_STAGES.ADVANCED]: ['jv_security', 'jv_microservices', 'sk_docker'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'jv_capstone'],
    },
  },
  {
    id: 'trk_mobile',
    name: 'Mobile App Developer',
    startTitle: 'Trainee Mobile Developer',
    categoryId: TRACK_CATEGORIES.ENGINEERING,
    icon: 'smartphone',
    summary: 'Builds Android and iOS apps with React Native.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['fs_js', 'sk_git', 'fs_js_adv'],
      [PATH_STAGES.CORE]: ['fs_react', 'mb_rn', 'mb_navigation', 'mb_device'],
      [PATH_STAGES.ADVANCED]: ['fs_typescript', 'mb_testing', 'mb_release'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'mb_capstone'],
    },
  },

  // Data and AI.
  {
    id: 'trk_ai_engineer',
    name: 'AI / ML Engineer',
    startTitle: 'Trainee AI Engineer',
    categoryId: TRACK_CATEGORIES.DATA_AI,
    icon: 'brain',
    summary: 'Builds machine learning models and LLM-powered features for client products.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['ai_python', 'ai_math', 'ai_pandas', 'sk_sql', 'sk_git'],
      [PATH_STAGES.CORE]: ['ai_ml', 'ai_dl', 'ai_nlp'],
      [PATH_STAGES.ADVANCED]: ['ai_llm', 'ai_rag', 'ai_mlops', 'ai_responsible'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'ai_capstone'],
    },
  },
  {
    id: 'trk_data_analyst',
    name: 'Data Analyst',
    startTitle: 'Trainee Data Analyst',
    categoryId: TRACK_CATEGORIES.DATA_AI,
    icon: 'chart',
    summary: 'Finds answers in data and shares them in reports and dashboards.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['sk_excel', 'sk_sql', 'da_stats'],
      [PATH_STAGES.CORE]: ['ai_python', 'ai_pandas', 'da_viz'],
      [PATH_STAGES.ADVANCED]: ['da_powerbi', 'da_storytelling'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'da_capstone'],
    },
  },

  // Quality, cloud and security.
  {
    id: 'trk_qa',
    name: 'QA Automation Engineer',
    startTitle: 'Trainee QA Engineer',
    categoryId: TRACK_CATEGORIES.CLOUD_QUALITY,
    icon: 'bug',
    summary: 'Finds bugs before clients do, with manual tests and automated test suites.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['qa_fundamentals', 'qa_manual', 'sk_sql', 'sk_git'],
      [PATH_STAGES.CORE]: ['fs_js', 'qa_api', 'qa_playwright'],
      [PATH_STAGES.ADVANCED]: ['qa_performance', 'qa_ci'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'qa_capstone'],
    },
  },
  {
    id: 'trk_devops',
    name: 'DevOps and Cloud Engineer',
    startTitle: 'Trainee Cloud Engineer',
    categoryId: TRACK_CATEGORIES.CLOUD_QUALITY,
    icon: 'cloud',
    summary: 'Builds and runs the cloud platforms, pipelines and monitoring for client apps.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['do_linux', 'do_networking', 'sk_git', 'ai_python'],
      [PATH_STAGES.CORE]: ['sk_docker', 'do_aws', 'do_cicd'],
      [PATH_STAGES.ADVANCED]: ['do_k8s', 'do_terraform', 'do_monitoring', 'cs_cloudsec'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'do_capstone'],
    },
  },
  {
    id: 'trk_security',
    name: 'Cybersecurity Analyst',
    startTitle: 'Trainee Security Analyst',
    categoryId: TRACK_CATEGORIES.CLOUD_QUALITY,
    icon: 'shield',
    summary: 'Protects the company and its clients from attacks and proves compliance.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['do_networking', 'do_linux', 'cs_fundamentals'],
      [PATH_STAGES.CORE]: ['cs_owasp', 'cs_soc', 'cs_vapt'],
      [PATH_STAGES.ADVANCED]: ['cs_ir', 'cs_cloudsec', 'cs_iso'],
      [PATH_STAGES.PROJECT]: ['sk_communication', 'cs_capstone'],
    },
  },
  {
    id: 'trk_it_support',
    name: 'IT Support Engineer',
    startTitle: 'Trainee IT Support Engineer',
    categoryId: TRACK_CATEGORIES.CLOUD_QUALITY,
    icon: 'headset',
    summary: 'Keeps every laptop, account and office system working for our people.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['it_hardware', 'do_networking', 'it_itil'],
      [PATH_STAGES.CORE]: ['it_windows_ad', 'it_m365', 'do_linux'],
      [PATH_STAGES.ADVANCED]: ['it_endpoint', 'cs_fundamentals'],
      [PATH_STAGES.PROJECT]: ['sk_communication', 'it_capstone'],
    },
  },

  // Design.
  {
    id: 'trk_ui_ux',
    name: 'UI/UX Designer',
    startTitle: 'Trainee Product Designer',
    categoryId: TRACK_CATEGORIES.DESIGN,
    icon: 'palette',
    summary: 'Researches users and designs products that are easy and pleasant to use.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['ux_principles', 'ux_research', 'ux_ia'],
      [PATH_STAGES.CORE]: ['ux_figma', 'ux_prototyping', 'ux_design_systems', 'fe_a11y'],
      [PATH_STAGES.ADVANCED]: ['ux_usability', 'fs_html', 'fs_css', 'ux_handoff'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'ux_capstone'],
    },
  },

  // Business and delivery.
  {
    id: 'trk_business_analyst',
    name: 'Business Analyst',
    startTitle: 'Associate Business Analyst',
    categoryId: TRACK_CATEGORIES.BUSINESS,
    icon: 'clipboard',
    summary: 'Turns what clients need into clear requirements that teams can build.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['ba_fundamentals', 'sk_communication', 'sk_excel'],
      [PATH_STAGES.CORE]: ['ba_requirements', 'ba_process', 'ba_documentation', 'sk_sql'],
      [PATH_STAGES.ADVANCED]: ['ba_uat', 'da_powerbi'],
      [PATH_STAGES.PROJECT]: ['sk_agile', 'ba_capstone'],
    },
  },
  {
    id: 'trk_project_manager',
    name: 'Associate Project Manager',
    startTitle: 'Project Coordinator',
    categoryId: TRACK_CATEGORIES.BUSINESS,
    icon: 'kanban',
    summary: 'Plans the work, keeps the team on track and keeps the client informed.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['pm_fundamentals', 'sk_communication', 'sk_excel'],
      [PATH_STAGES.CORE]: ['sk_agile', 'pm_planning', 'pm_risk'],
      [PATH_STAGES.ADVANCED]: ['pm_stakeholders', 'pm_metrics', 'pm_contracts'],
      [PATH_STAGES.PROJECT]: ['pm_capstone'],
    },
  },
  {
    id: 'trk_sales',
    name: 'Business Development Executive',
    startTitle: 'Sales Trainee',
    categoryId: TRACK_CATEGORIES.BUSINESS,
    icon: 'handshake',
    summary: 'Finds new clients and wins projects for the company.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['sl_offerings', 'sl_it_basics', 'sk_communication'],
      [PATH_STAGES.CORE]: ['sl_prospecting', 'sl_social_selling', 'sl_crm', 'sl_discovery'],
      [PATH_STAGES.ADVANCED]: ['sl_proposals', 'sl_negotiation'],
      [PATH_STAGES.PROJECT]: ['sl_capstone'],
    },
  },
  {
    id: 'trk_marketing',
    name: 'Digital Marketing Executive',
    startTitle: 'Marketing Intern',
    categoryId: TRACK_CATEGORIES.BUSINESS,
    icon: 'megaphone',
    summary: 'Brings in leads with content, search, social media and campaigns.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['mk_fundamentals', 'sl_offerings', 'mk_content'],
      [PATH_STAGES.CORE]: ['mk_seo', 'mk_social', 'mk_email'],
      [PATH_STAGES.ADVANCED]: ['mk_paid', 'mk_analytics', 'mk_ai_tools'],
      [PATH_STAGES.PROJECT]: ['mk_capstone'],
    },
  },

  // Corporate functions.
  {
    id: 'trk_hr',
    name: 'HR Generalist',
    startTitle: 'HR Associate',
    categoryId: TRACK_CATEGORIES.CORPORATE,
    icon: 'users',
    summary: 'Hires, onboards and looks after the people of the company.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['hr_lifecycle', 'hr_policies', 'sk_communication'],
      [PATH_STAGES.CORE]: ['hr_recruitment', 'hr_onboarding', 'hr_hrms', 'sk_excel'],
      [PATH_STAGES.ADVANCED]: ['hr_labour_law', 'hr_engagement', 'hr_performance'],
      [PATH_STAGES.PROJECT]: ['hr_capstone'],
    },
  },
  {
    id: 'trk_finance',
    name: 'Finance and Accounts Executive',
    startTitle: 'Accounts Associate',
    categoryId: TRACK_CATEGORIES.CORPORATE,
    icon: 'wallet',
    summary: 'Keeps the books, bills clients, pays taxes on time and reports the numbers.',
    stages: {
      [PATH_STAGES.FOUNDATIONS]: ['fn_accounting', 'sk_excel'],
      [PATH_STAGES.CORE]: ['fn_books', 'fn_gst_tds', 'fn_billing'],
      [PATH_STAGES.ADVANCED]: ['fn_mis', 'fn_audit'],
      [PATH_STAGES.PROJECT]: ['fn_capstone'],
    },
  },
];

/** The onboarding courses that every track starts with (level 1), in order. */
export const ONBOARDING_COURSE_IDS = [
  'onb_orientation',
  'onb_code_of_conduct',
  'onb_posh',
  'onb_infosec',
  'onb_data_privacy',
];
