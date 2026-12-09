/**
 * Mock "path courses" table: every course that a learning path can contain.
 * A path (src/data/careerTracks.js) lists course ids in order; one course can be in many paths
 * (for example Git or SQL). In Phase 2 these rows join the "courses" table.
 *
 * The fields (the same in every row):
 * id:      a unique key. The start shows the area: onb_ onboarding, sk_ shared skill,
 *          fs_ full stack, fe_ frontend, jv_ Java, mb_ mobile, ai_ AI, da_ data,
 *          qa_ testing, do_ DevOps, cs_ security, it_ IT support, ux_ design,
 *          ba_ business analysis, pm_ project management, sl_ sales,
 *          mk_ marketing, hr_ human resources, fn_ finance.
 * title:   the course name the game shows on the apple card.
 * hours:   how long the course takes. XP = hours x XP_PER_HOUR.
 * summary: one sentence about what the learner can do after the course.
 */
// "export" lets the service import the array. Each object is one row.
export const pathCourses = [
  // Level 1, the same for every new joiner: company induction and compliance.
  { id: 'onb_orientation', title: 'Welcome to the Company: Orientation', hours: 3, summary: 'Our story, clients, delivery model, teams and the people you will work with.' },
  { id: 'onb_code_of_conduct', title: 'Code of Conduct and Business Ethics', hours: 1, summary: 'How we behave with colleagues and clients, gifts, conflicts of interest and speaking up.' },
  { id: 'onb_posh', title: 'Prevention of Sexual Harassment (POSH)', hours: 1, summary: 'What harassment is, how to report it and how the Internal Committee works.' },
  { id: 'onb_infosec', title: 'Information Security Awareness', hours: 2, summary: 'Phishing, passwords, MFA, clean desk and how to report a security incident.' },
  { id: 'onb_data_privacy', title: 'Data Privacy and Client Confidentiality', hours: 2, summary: 'NDAs, personal data, the DPDP Act and how we keep client data safe.' },

  // Shared skills that many paths use.
  { id: 'sk_git', title: 'Git and GitHub Workflow', hours: 6, summary: 'Commits, branches, pull requests, code review and fixing merge conflicts.' },
  { id: 'sk_sql', title: 'SQL and Relational Databases', hours: 10, summary: 'Tables, keys, joins, grouping and writing queries that answer real questions.' },
  { id: 'sk_agile', title: 'Agile, Scrum and Jira', hours: 4, summary: 'Sprints, stand-ups, user stories, estimates and how a project team works day to day.' },
  { id: 'sk_excel', title: 'Excel for Business: Formulas, Pivots and Charts', hours: 8, summary: 'Lookups, pivot tables, clean data and charts that managers can read.' },
  { id: 'sk_docker', title: 'Docker and Containers', hours: 8, summary: 'Images, containers, Dockerfiles and Docker Compose for local and shared environments.' },
  { id: 'sk_communication', title: 'Business Communication and Email Etiquette', hours: 3, summary: 'Clear emails, client calls, meeting notes and how to escalate a problem politely.' },

  // Full stack and frontend web development.
  { id: 'fs_html', title: 'HTML5 and Semantic Markup', hours: 8, summary: 'Page structure, forms, links, images and the right element for each job.' },
  { id: 'fs_css', title: 'CSS3, Flexbox and Grid', hours: 12, summary: 'Selectors, the box model, Flexbox, Grid and responsive layouts from 360px up.' },
  { id: 'fs_js', title: 'JavaScript Fundamentals', hours: 16, summary: 'Variables, functions, arrays, objects, the DOM and events.' },
  { id: 'fs_js_adv', title: 'Modern JavaScript: ES6+, Async and Fetch', hours: 12, summary: 'Modules, destructuring, promises, async/await and calling REST APIs.' },
  { id: 'fs_tailwind', title: 'Responsive Design with Tailwind CSS', hours: 6, summary: 'Utility classes, design tokens, breakpoints and reusable components.' },
  { id: 'fs_react', title: 'React Fundamentals', hours: 16, summary: 'Components, props, state, effects, lists and forms.' },
  { id: 'fs_react_adv', title: 'React Router, State and Data Fetching', hours: 12, summary: 'Routes, layouts, context, TanStack Query and loading and error states.' },
  { id: 'fs_node', title: 'Node.js and Express REST APIs', hours: 16, summary: 'Routes, middleware, validation, error handling and a clean API structure.' },
  { id: 'fs_postgres_prisma', title: 'PostgreSQL with Prisma ORM', hours: 10, summary: 'Schema design, migrations, relations and safe queries from Node.js.' },
  { id: 'fs_auth', title: 'Authentication, JWT and Web Security', hours: 10, summary: 'Password hashing, sessions and JWTs, roles, CORS and the OWASP basics.' },
  { id: 'fs_testing', title: 'Testing with Vitest and Testing Library', hours: 10, summary: 'Unit, component and API tests that catch bugs before review.' },
  { id: 'fs_typescript', title: 'TypeScript for Web Apps', hours: 10, summary: 'Types, interfaces, generics and typing React components and APIs.' },
  { id: 'fs_cicd_deploy', title: 'CI/CD and Cloud Deployment', hours: 8, summary: 'GitHub Actions, environment variables and deploying a full stack app.' },
  { id: 'fs_capstone', title: 'Capstone: Build and Ship a Full Stack App', hours: 40, summary: 'Plan, build, test and deploy a real app with a team, then demo it.' },
  { id: 'fe_a11y', title: 'Web Accessibility (WCAG 2.2)', hours: 6, summary: 'Keyboard use, screen readers, colour contrast and accessible forms.' },
  { id: 'fe_performance', title: 'Web Performance and Core Web Vitals', hours: 6, summary: 'LCP, INP and CLS, code splitting, images and measuring with Lighthouse.' },
  { id: 'fe_nextjs', title: 'Next.js and Server Rendering', hours: 12, summary: 'The App Router, server components, data fetching and SEO.' },
  { id: 'fe_capstone', title: 'Capstone: Ship a Client-Ready Frontend', hours: 32, summary: 'Turn a Figma design into a fast, accessible, tested frontend.' },

  // Java backend development.
  { id: 'jv_core', title: 'Core Java and Object-Oriented Programming', hours: 20, summary: 'Classes, objects, inheritance, interfaces and clean Java code.' },
  { id: 'jv_collections', title: 'Java Collections, Streams and Exceptions', hours: 12, summary: 'Lists, maps, the Stream API, generics and error handling.' },
  { id: 'jv_jpa', title: 'JDBC, JPA and Hibernate', hours: 10, summary: 'Connect Java to a database, map entities and write repository code.' },
  { id: 'jv_spring_boot', title: 'Spring Boot Fundamentals', hours: 14, summary: 'Dependency injection, configuration, profiles and project structure.' },
  { id: 'jv_rest', title: 'REST APIs with Spring Boot', hours: 12, summary: 'Controllers, DTOs, validation, error handling and OpenAPI docs.' },
  { id: 'jv_security', title: 'Spring Security and JWT', hours: 8, summary: 'Login, roles, JWT filters and protecting endpoints.' },
  { id: 'jv_testing', title: 'Testing with JUnit and Mockito', hours: 8, summary: 'Unit tests, mocks and integration tests for Spring services.' },
  { id: 'jv_microservices', title: 'Microservices with Spring Cloud', hours: 14, summary: 'Service discovery, API gateways, config servers and messaging.' },
  { id: 'jv_capstone', title: 'Capstone: Build a Banking Microservice', hours: 36, summary: 'Design, build, test and containerise a set of Spring Boot services.' },

  // Mobile app development.
  { id: 'mb_rn', title: 'React Native Fundamentals', hours: 14, summary: 'Core components, styling, lists and running apps on Android and iOS.' },
  { id: 'mb_navigation', title: 'Navigation, State and Offline Storage', hours: 10, summary: 'React Navigation, global state and storing data on the device.' },
  { id: 'mb_device', title: 'APIs, Push Notifications and Device Features', hours: 10, summary: 'Camera, location, permissions, push messages and REST APIs.' },
  { id: 'mb_testing', title: 'Mobile Testing and Debugging', hours: 6, summary: 'Device testing, crash reports, performance and Detox basics.' },
  { id: 'mb_release', title: 'Releasing to the App Store and Play Store', hours: 6, summary: 'Builds, signing, store listings, reviews and over-the-air updates.' },
  { id: 'mb_capstone', title: 'Capstone: Publish a Mobile App', hours: 32, summary: 'Build a complete app for a client brief and prepare it for the stores.' },

  // AI and machine learning.
  { id: 'ai_python', title: 'Python Programming', hours: 16, summary: 'Syntax, data types, functions, files, packages and virtual environments.' },
  { id: 'ai_math', title: 'Math for ML: Linear Algebra, Probability and Statistics', hours: 14, summary: 'Vectors, matrices, distributions and the statistics behind models.' },
  { id: 'ai_pandas', title: 'NumPy, Pandas and Data Wrangling', hours: 12, summary: 'Load, clean, join and reshape data sets in Python.' },
  { id: 'ai_ml', title: 'Machine Learning with scikit-learn', hours: 16, summary: 'Regression, classification, clustering and model evaluation.' },
  { id: 'ai_dl', title: 'Deep Learning with PyTorch', hours: 16, summary: 'Neural networks, training loops, CNNs and transfer learning.' },
  { id: 'ai_nlp', title: 'NLP and Transformers', hours: 12, summary: 'Tokens, embeddings, attention and fine-tuning transformer models.' },
  { id: 'ai_llm', title: 'Building with LLM APIs and Prompt Engineering', hours: 10, summary: 'Prompts, tool use, structured output and evaluating model answers.' },
  { id: 'ai_rag', title: 'RAG, Vector Databases and AI Agents', hours: 12, summary: 'Chunking, embeddings, retrieval, agents and guardrails.' },
  { id: 'ai_mlops', title: 'MLOps: Deploying and Monitoring Models', hours: 10, summary: 'Model APIs, experiment tracking, drift and cost monitoring.' },
  { id: 'ai_responsible', title: 'Responsible AI and Data Ethics', hours: 4, summary: 'Bias, privacy, safety and the rules for using AI with client data.' },
  { id: 'ai_capstone', title: 'Capstone: Ship an AI Assistant for a Client', hours: 36, summary: 'Build, evaluate and deploy a retrieval-based assistant end to end.' },

  // Data analysis.
  { id: 'da_stats', title: 'Statistics for Data Analysis', hours: 8, summary: 'Averages, spread, correlation, sampling and A/B tests.' },
  { id: 'da_viz', title: 'Data Visualization Principles', hours: 6, summary: 'Pick the right chart, use colour with care and avoid misleading graphs.' },
  { id: 'da_powerbi', title: 'Power BI Dashboards', hours: 12, summary: 'Data models, DAX measures, filters and dashboards for managers.' },
  { id: 'da_storytelling', title: 'Data Storytelling and Reporting', hours: 4, summary: 'Turn numbers into a clear message and a decision.' },
  { id: 'da_capstone', title: 'Capstone: Build a Business KPI Dashboard', hours: 24, summary: 'Clean real data, model it and present a dashboard to stakeholders.' },

  // Quality assurance and test automation.
  { id: 'qa_fundamentals', title: 'Software Testing Fundamentals and the STLC', hours: 6, summary: 'Test levels, test types, the testing life cycle and quality metrics.' },
  { id: 'qa_manual', title: 'Test Case Design and Bug Reporting', hours: 8, summary: 'Boundary values, equivalence classes, test plans and clear bug reports.' },
  { id: 'qa_api', title: 'API Testing with Postman', hours: 8, summary: 'Requests, assertions, collections, environments and Newman runs.' },
  { id: 'qa_playwright', title: 'UI Test Automation with Playwright', hours: 14, summary: 'Locators, page objects, fixtures and stable end-to-end tests.' },
  { id: 'qa_performance', title: 'Performance Testing with k6 and JMeter', hours: 8, summary: 'Load, stress and spike tests and reading the results.' },
  { id: 'qa_ci', title: 'Test Automation in CI/CD', hours: 6, summary: 'Run tests on every pull request, with reports and flaky-test fixes.' },
  { id: 'qa_capstone', title: 'Capstone: Automate a Regression Suite', hours: 24, summary: 'Plan and automate UI and API tests for a real app and run them in CI.' },

  // DevOps and cloud.
  { id: 'do_linux', title: 'Linux and Shell Scripting', hours: 12, summary: 'Files, permissions, processes, services and Bash scripts.' },
  { id: 'do_networking', title: 'Networking Fundamentals', hours: 8, summary: 'IP, DNS, HTTP, ports, firewalls, load balancers and VPNs.' },
  { id: 'do_aws', title: 'AWS Cloud Essentials', hours: 14, summary: 'EC2, S3, IAM, VPC, RDS and the shared responsibility model.' },
  { id: 'do_k8s', title: 'Kubernetes Fundamentals', hours: 14, summary: 'Pods, deployments, services, config and scaling apps.' },
  { id: 'do_cicd', title: 'CI/CD Pipelines with GitHub Actions', hours: 8, summary: 'Build, test and deploy pipelines, secrets and release strategies.' },
  { id: 'do_terraform', title: 'Infrastructure as Code with Terraform', hours: 10, summary: 'Providers, modules, state and reviewing infrastructure changes.' },
  { id: 'do_monitoring', title: 'Monitoring and Logging: Prometheus and Grafana', hours: 8, summary: 'Metrics, logs, alerts, dashboards and on-call basics.' },
  { id: 'do_capstone', title: 'Capstone: Deploy a Production-Ready Platform', hours: 32, summary: 'Containerise, provision and monitor a multi-service app on the cloud.' },

  // Cybersecurity.
  { id: 'cs_fundamentals', title: 'Security Fundamentals and the CIA Triad', hours: 6, summary: 'Threats, risks, controls, cryptography basics and security roles.' },
  { id: 'cs_owasp', title: 'Web Application Security: OWASP Top 10', hours: 10, summary: 'Injection, broken access control, XSS and how to test for them.' },
  { id: 'cs_soc', title: 'SOC Operations and SIEM', hours: 12, summary: 'Log sources, alerts, triage and working in a security operations centre.' },
  { id: 'cs_vapt', title: 'Vulnerability Assessment and Penetration Testing', hours: 14, summary: 'Scanning, Burp Suite, exploitation basics and writing VAPT reports.' },
  { id: 'cs_ir', title: 'Incident Response and Digital Forensics', hours: 8, summary: 'Contain, investigate, recover and report a security incident.' },
  { id: 'cs_cloudsec', title: 'Cloud Security Essentials', hours: 8, summary: 'IAM, encryption, logging and secure cloud configuration.' },
  { id: 'cs_iso', title: 'ISO 27001 and Compliance Frameworks', hours: 6, summary: 'Controls, audits, SOC 2 and evidence for client security reviews.' },
  { id: 'cs_capstone', title: 'Capstone: Run a Security Assessment', hours: 24, summary: 'Assess a test app, find and rate risks and present the fixes.' },

  // IT support.
  { id: 'it_hardware', title: 'Computer Hardware and OS Installation', hours: 6, summary: 'Laptop parts, Windows and macOS setup, drivers and imaging.' },
  { id: 'it_windows_ad', title: 'Windows Server and Active Directory', hours: 10, summary: 'Users, groups, group policies, DNS and DHCP.' },
  { id: 'it_m365', title: 'Microsoft 365 and Email Administration', hours: 8, summary: 'Mailboxes, Teams, SharePoint, licences and common user problems.' },
  { id: 'it_itil', title: 'ITIL Foundations and Ticketing', hours: 6, summary: 'Incidents, requests, SLAs, escalations and the service desk tool.' },
  { id: 'it_endpoint', title: 'Endpoint Security and Device Management', hours: 6, summary: 'Antivirus, patching, Intune, encryption and asset records.' },
  { id: 'it_capstone', title: 'Capstone: Run the Service Desk for a Week', hours: 20, summary: 'Handle real tickets with a mentor and meet the SLA targets.' },

  // UI/UX design.
  { id: 'ux_principles', title: 'Design Principles: Layout, Colour and Typography', hours: 8, summary: 'Hierarchy, spacing, grids, colour and type that is easy to read.' },
  { id: 'ux_research', title: 'User Research and Personas', hours: 8, summary: 'Interviews, surveys, personas and journey maps.' },
  { id: 'ux_ia', title: 'Information Architecture and User Flows', hours: 6, summary: 'Site maps, navigation, card sorting and task flows.' },
  { id: 'ux_figma', title: 'Figma Essentials', hours: 10, summary: 'Frames, auto layout, components, variants and team libraries.' },
  { id: 'ux_prototyping', title: 'Wireframing and Interactive Prototyping', hours: 8, summary: 'Low and high fidelity screens and clickable prototypes.' },
  { id: 'ux_design_systems', title: 'Design Systems and Components', hours: 8, summary: 'Tokens, component rules and keeping many screens consistent.' },
  { id: 'ux_usability', title: 'Usability Testing', hours: 6, summary: 'Plan a test, run sessions, find problems and rank the fixes.' },
  { id: 'ux_handoff', title: 'Developer Handoff and Design QA', hours: 4, summary: 'Specs, redlines, states and checking the built screens.' },
  { id: 'ux_capstone', title: 'Capstone: Redesign a Client Product Flow', hours: 28, summary: 'Research, design, test and hand off one complete product flow.' },

  // Business analysis.
  { id: 'ba_fundamentals', title: 'Business Analysis Fundamentals (BABOK)', hours: 6, summary: 'The BA role, stakeholders, scope and the analysis life cycle.' },
  { id: 'ba_requirements', title: 'Requirements Elicitation and User Stories', hours: 8, summary: 'Workshops, interviews, user stories and acceptance criteria.' },
  { id: 'ba_process', title: 'Process Modelling with BPMN and UML', hours: 8, summary: 'As-is and to-be processes, use cases and activity diagrams.' },
  { id: 'ba_documentation', title: 'Writing BRDs, FRDs and SRS Documents', hours: 6, summary: 'Clear, testable requirement documents that developers can build from.' },
  { id: 'ba_uat', title: 'UAT and Stakeholder Management', hours: 6, summary: 'Plan user acceptance tests, manage sign-off and handle change requests.' },
  { id: 'ba_capstone', title: 'Capstone: Analyse a Client Requirement', hours: 20, summary: 'Take a raw client brief to signed-off requirements and a backlog.' },

  // Project management and delivery.
  { id: 'pm_fundamentals', title: 'Project Management Fundamentals', hours: 6, summary: 'Scope, time, cost, quality and the project life cycle.' },
  { id: 'pm_planning', title: 'Estimation, Planning and Scheduling', hours: 8, summary: 'Work breakdown, estimates, milestones and resource plans.' },
  { id: 'pm_risk', title: 'Risk, Issue and Change Management', hours: 6, summary: 'Risk registers, RAID logs and controlling scope changes.' },
  { id: 'pm_stakeholders', title: 'Stakeholder and Client Communication', hours: 6, summary: 'Status calls, steering meetings and handling difficult conversations.' },
  { id: 'pm_metrics', title: 'Delivery Metrics and Status Reporting', hours: 4, summary: 'Velocity, burn-down, RAG status and reports clients trust.' },
  { id: 'pm_contracts', title: 'IT Services Contracts: Fixed Price and T&M', hours: 4, summary: 'SOWs, fixed price and time-and-material, SLAs and invoicing milestones.' },
  { id: 'pm_capstone', title: 'Capstone: Run a Sprint for a Live Project', hours: 24, summary: 'Plan, run and report a two-week sprint with a mentor.' },

  // Sales and business development.
  { id: 'sl_offerings', title: 'Our Services and Solutions Portfolio', hours: 4, summary: 'What we sell, for which industries, and our best case studies.' },
  { id: 'sl_it_basics', title: 'IT Basics for Sales: Cloud, AI and Software Delivery', hours: 6, summary: 'Enough tech to talk with confidence to CTOs and buyers.' },
  { id: 'sl_prospecting', title: 'Lead Generation and Prospecting', hours: 6, summary: 'Ideal customer profiles, research, cold email and call scripts.' },
  { id: 'sl_social_selling', title: 'LinkedIn Sales Navigator and Social Selling', hours: 4, summary: 'Find decision makers, build a profile buyers trust and start conversations.' },
  { id: 'sl_crm', title: 'CRM with HubSpot and Salesforce', hours: 4, summary: 'Leads, deals, pipelines, activities and clean CRM data.' },
  { id: 'sl_discovery', title: 'Discovery Calls and Needs Analysis', hours: 6, summary: 'Ask the right questions, find pain points and qualify with BANT.' },
  { id: 'sl_proposals', title: 'Writing Proposals and RFP Responses', hours: 6, summary: 'Structure, pricing sections, case studies and winning themes.' },
  { id: 'sl_negotiation', title: 'Negotiation and Closing', hours: 4, summary: 'Handle objections, negotiate value and close the deal.' },
  { id: 'sl_capstone', title: 'Capstone: Mock Pitch to a Client Panel', hours: 12, summary: 'Research a prospect, run discovery and pitch a proposal to a panel.' },

  // Digital marketing.
  { id: 'mk_fundamentals', title: 'Marketing Fundamentals for B2B IT', hours: 4, summary: 'Buyer personas, positioning, the funnel and how IT services are bought.' },
  { id: 'mk_content', title: 'Content Marketing and Copywriting', hours: 8, summary: 'Blogs, case studies, landing pages and writing that converts.' },
  { id: 'mk_seo', title: 'SEO Fundamentals', hours: 8, summary: 'Keywords, on-page SEO, technical SEO and link building.' },
  { id: 'mk_social', title: 'Social Media Marketing', hours: 6, summary: 'LinkedIn-first content plans, posting calendars and engagement.' },
  { id: 'mk_email', title: 'Email Marketing and Automation', hours: 6, summary: 'Lists, segments, nurture flows and email performance.' },
  { id: 'mk_paid', title: 'Google Ads and Paid Campaigns', hours: 8, summary: 'Search and LinkedIn ads, budgets, bidding and landing pages.' },
  { id: 'mk_analytics', title: 'Google Analytics 4 and Campaign Tracking', hours: 6, summary: 'Events, conversions, UTM links and campaign reports.' },
  { id: 'mk_ai_tools', title: 'AI Tools for Marketers', hours: 4, summary: 'Use AI for research, drafts and images, with brand and legal checks.' },
  { id: 'mk_capstone', title: 'Capstone: Plan and Run a Lead Campaign', hours: 16, summary: 'Plan, launch and report a small campaign for one of our services.' },

  // Human resources.
  { id: 'hr_lifecycle', title: 'The Employee Lifecycle', hours: 4, summary: 'Hire, onboard, develop, retain and exit: what HR does at each stage.' },
  { id: 'hr_policies', title: 'Company HR Policies and Leave Rules', hours: 4, summary: 'Leave, attendance, holidays, benefits and how to explain them.' },
  { id: 'hr_recruitment', title: 'Technical Recruitment for IT Roles', hours: 8, summary: 'Read tech job descriptions, source on job portals and screen candidates.' },
  { id: 'hr_onboarding', title: 'Running Onboarding and Induction', hours: 4, summary: 'Joining documents, day-one plans and the 30-60-90 day check-ins.' },
  { id: 'hr_hrms', title: 'HRMS and Payroll Basics', hours: 6, summary: 'Employee records, the payroll cycle, PF, ESI and payslips.' },
  { id: 'hr_labour_law', title: 'Indian Labour Law Essentials', hours: 6, summary: 'Shops and Establishments Act, gratuity, maternity benefit and the new labour codes.' },
  { id: 'hr_engagement', title: 'Employee Engagement and Culture', hours: 4, summary: 'Surveys, events, recognition and keeping good people.' },
  { id: 'hr_performance', title: 'Performance Management and Appraisals', hours: 6, summary: 'Goals, OKRs, review cycles, feedback and improvement plans.' },
  { id: 'hr_capstone', title: 'Capstone: Hire and Onboard a Fresher Batch', hours: 16, summary: 'Run a mini hiring drive and plan the onboarding of the new batch.' },

  // Finance and accounts.
  { id: 'fn_accounting', title: 'Accounting Fundamentals', hours: 8, summary: 'Journals, ledgers, trial balance and financial statements.' },
  { id: 'fn_books', title: 'Tally and Zoho Books', hours: 8, summary: 'Vouchers, invoices, bank reconciliation and reports.' },
  { id: 'fn_gst_tds', title: 'GST and TDS Compliance', hours: 8, summary: 'GST on IT services, export invoices, returns and TDS deductions.' },
  { id: 'fn_billing', title: 'Client Billing and Revenue for IT Services', hours: 6, summary: 'Milestone and T&M billing, timesheets, revenue recognition and collections.' },
  { id: 'fn_mis', title: 'Budgeting and MIS Reports', hours: 6, summary: 'Budgets, project profitability and monthly reports for leaders.' },
  { id: 'fn_audit', title: 'Internal Controls and Audits', hours: 4, summary: 'Approvals, documentation and getting ready for statutory audits.' },
  { id: 'fn_capstone', title: 'Capstone: Close the Books for a Month', hours: 16, summary: 'Run a full month-end close for a sample project business.' },
];
