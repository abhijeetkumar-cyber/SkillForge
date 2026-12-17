# SkillForge

Company training platform (first named EduNova): training for every role in a company, such as HR policies, full stack, AI, security and leadership. Four roles: Trainee (stored as `employee`), Manager, Trainer, Admin. Accounts are invite-only (no public sign-up); compliance reports replace payments (ADR-007). A React SPA in `client/` on a Node/Express API in `backend/` with MongoDB Atlas (Mongoose), Backblaze B2 file storage and Brevo (ADR-010, ADR-011, ADR-012: B2 replaced Cloudflare R2 because R2 asks for a card; every service is on a free tier with no card, D13; plan: `docs/plans/2026-12-11-backend-audit-and-plan.md`). Phases 0–9 are done (Phase 9, 2026-12-13: every React service calls the API; the mock data is deleted); Phase 10 (deployment: one Render service for the website and the API, ADR-013; Cloudflare Pages is optional) is prepared and waits for the keys (`docs/plans/inputs-needed.md`, `docs/guides/deployment-guide.md`).

## Quick Start

```bash
cd backend && npm ci && npm run dev   # the API on http://localhost:4000 (needs backend/.env from .env.example)
cd client  && npm ci && npm run dev   # http://localhost:5173; Vite proxies /api to the API
npm run build                         # (in client/) production build in client/dist/
```

npm commands run in `client/` or `backend/`, never in the repo root. The app needs the API: without it every page shows a "cannot reach the server" error. `npm run seed` (in `backend/`) makes demo users in a development database only. Requires Node 22.22+ (React Router 8).

## Directory Structure

```
skillforge/                     # Project folder and Git root (first named edunova/)
├── client/                      # Phase 1 React SPA (skillforge-client)
│   ├── vite.config.js           # react + tailwindcss plugins, @ -> src alias, dev proxy /api -> http://localhost:4000
│   └── src/
│       ├── main.jsx             # createRoot + QueryClientProvider + AuthProvider + WorldProvider (WorldBackdrop: the animated island world behind the trainee pages) + RouterProvider; Fraunces (headings, every page) and Inter (text) fonts
│       ├── index.css            # Tailwind 4: @theme brand + the old cartoon token names (ink, paper, grass, sand, wood, sun, berry, slate, brand) holding the forest palette since 4.46; night, moss, mist, glow, the landing tokens (pine-950/900/700/600, champagne, ivory, sage, --font-serif), the workspace tokens (forest-950/900/700/100, ivory-50, gold-500/200/700, muted, line),
│       │                        #   @utility btn, card, toon-panel, toon-sign, toon-tag, forest-panel, float-bob, world-page, grove-eyebrow, grove-display, grove-details, torch-cursor-zone (hides the system cursor while the torch cursor shows), torch-flicker,
│       │                        #   lux, lux-display, lux-eyebrow, lux-btn, lux-btn-ghost, lux-link, lux-panel, lux-focus, lux-icon-btn (the landing page look)
│       ├── routes/router.jsx    # the one route table; lazyPage() pages. PublicLayout: /, /ui-kit (dev only), *. RequireAuth > StaffLayout > RequireRole[staff]: /workspace/...
│       │                        #   (handle.crumb = breadcrumbs; per-page RequireRole: users, managers, departments, invitations, settings = admin; trainers = admin+manager;
│       │                        #   courses/new|:id|edit|preview and builder = trainer+admin). OLD_STAFF_ADDRESSES redirect /trainer*, /trainees, /team, /people, /admin* to /workspace.
│       │                        #   RequireAuth > AppLayout: the learner pages (/dashboard and /path are for trainees; staff reach /courses, /resources and /profile as "My training");
│       │                        #   /courses/:courseId/learn/:activityId (LearnPage); /people/:userId sends staff to the workspace (StaffRedirect)
│       ├── lib/                 # apiClient (api.get/post/..., onUnauthorized), cn(), queryClient + queryKeys + SIGNED_LINK_QUERY / PICTURE_LINK_QUERY, workspaceKeys (wsKeys, all start with 'ws'), downloadCsv, linkProviders, videoLinks, formatBytes, dates (date-fns), webgl (hasWebGL)
│       ├── hooks/               # useFinePointer (a mouse or trackpad: the torch cursor), useUrlFilters (page filters in the address), useFieldIds (form field ids), useAuth (session: status, user, signIn, signOut), usePrefersReducedMotion, useWorldStation (fly the camera to a page's island)
│       ├── context/             # authContext.js (session), worldContext.js (the island on screen)
│       ├── constants/           # roles.js (ROLES, ROLE_LABELS: 'employee' shows as "Trainee"), resources.js (types, topics, statuses), training.js (sources, ASSIGN_REQUEST_TEXT),
│       │                        #   invites.js (statuses and their words; link days are the admin setting on the server), portal.js (ROLE_HOME: staff go to /workspace, PEOPLE_LIST, homePathOf), workspace.js (wsPath: every workspace address), learning.js (activity types incl. practical, XP, learner levels, validation rules),
│       │                        #   courses.js (course status and levels, material kinds, FILE_RULES, question kinds, hand-in formats, review states, priorities, trainee resource categories)
│       ├── services/            # Every service calls the API through api (lib/apiClient) since Phase 9 and keeps the mock-era names and answer shapes: ApiError, authService (login, logout, me, invite),
│       │                        #   inviteService (one, bulk, resend, revoke, /invites/options), adminUserService, organisationService (departments), departmentService, settingsService, userService (trainers, managers, assign trainer),
│       │                        #   fileStorageService (three-step upload, signed links, downloadFile), courseBuilderService, courseService (catalogue, course page), courseLearningService (open, heartbeats, complete, demo reset in dev),
│       │                        #   learnerHomeService, attemptGrantService, submissionService, enrollmentService, trainingPathService, groupService, workspaceService, supervisionService, reportService,
│       │                        #   profileService (getUserProfile), resourceService (library), traineeResourceService, passwordResetService. No access rules or training numbers in the browser: the server makes them
│       ├── schemas/             # zod schemas (authSchemas, resourceSchemas, inviteSchemas, enrollmentSchemas, courseBuilderSchemas,
│       │                        #   submissionSchemas, traineeResourceSchemas (pdf, video, link), adminSchemas, settingsSchemas, pathSchemas, groupSchemas); the API checks the same rules again (backend/src/validators)
│       ├── layouts/             # PublicLayout (Navbar + Outlet + Footer: 404, ui-kit; LandingNav + LandingFooter on "/"), AppLayout (role sidebar + Outlet: the forest-look logged-in pages; page transition for trainees only), AuthLayout (two columns),
│       │                        #   StaffLayout (the Management Workspace of admin, manager and trainer: top bar with My training, StaffSidebar, Breadcrumbs, no 3D world, no animation)
│       ├── components/staff/    # The plain staff kit (index.js): StaffButton, staffButtonClasses, TextField, TextAreaField, SelectField, CheckboxField, StaffField, StaffFilePicker, Panel, PageHeader,
│       │                        #   StatCard, Tag, ProgressMeter, StaffDialog (native dialog), ConfirmDialog, LoadingState, EmptyMessage, ErrorMessage, FormError, table classes, staffToast,
│       │                        #   StaffSidebar (WORKSPACE_NAV by role), Breadcrumbs, StaffTabs, SearchField
│       ├── components/workspace/ # Workspace dialogs: UserEditDialog, InviteDialog, BulkInviteDialog, inviteOptions, AssignTrainerDialog, AddCourseDialog,
│       │                        #   TraineeResourceDialog, TraineeResourceTable, GroupFormDialog
│       ├── components/courseEditor/ # The trainer's course editor: CourseOutline, CourseDetailsForm, ThumbnailEditor, ModuleForm, ModuleEditor, NewActivityEditor, ActivityEditor,
│       │                        #   ActivityForm, QuestionsEditor, VideoUploadField, MaterialsEditor, MaterialForm, AllMaterialsView, AllAssessmentsView, PublishDialog;
│       │                        #   useBuilderMutation (cache update), useDirtyReport (unsaved edits), courseFormValues, activityFormValues
│       ├── components/trainer/  # CourseStatusTag, FilePreviewDialog (PDF, video, image), AssignCourseDialog (several trainees, dates, priority)
│       ├── components/layout/   # Logo (to prop), Navbar, Footer, PageLoader, AppSidebar (sidebar from lg, drawer below; links by role)
│       ├── components/world/    # The animated island world behind the trainee pages (R3F, lazy; the original 3D world, landing colours since 4.47): WorldBackdrop (shade, lesson cover;
│       │                        #   staff get a still green), WorldCanvas, CameraDirector (GSAP flights), FloatingIsland, IslandLandmark, SnakeCharacter, WorldMascot (wanders, pauses, looks round),
│       │                        #   SkyDome, CloudLayer, PollenField, SunLight, WorldFallback (no WebGL), worldStations ("lesson" = the course island, covered), toon (WORLD_COLORS, seededRandom),
│       │                        #   sparkTexture, threeConsole (drops the THREE.Clock notice of Fiber 9; remove with Fiber 10), WorldProvider, StatSticker (ui-kit only)
│       ├── components/grove/    # The trainee page parts of 4.46: GroveHeader (page h1), Reveal (whileInView, trainees only)
│       ├── components/landing/  # The landing page frame and sections: LandingNav, LandingFooter, StorySections (introduction, capabilities index, how it works), landingJump (navbar jumps)
│       ├── components/forest/   # The forest homepage: ForestJourney (scroll story, ScrollTrigger), lazy ForestScene (ForestEnvironment, SnakePath + SerpentCameos + ForestSerpent (its slit eyes turn toward the way it moves),
│       │                        #   CameraController (camera rail, parallax), DynamicLighting (mood of each place), FireflySystem, FeatureLocation + FeatureSetPieces + FeatureReveal),
│       │                        #   CinematicIntro, FloatingFeaturePanel (scroll-tied stage transition), FeaturePreview, JourneyControls, SceneTransition, ForestFallback,
│       │                        #   PlatformOverview; forestStory (acts, places, cameos, steps, times, links), forestState, forestTimeline, forestPath (cameo plan), forestLayout,
│       │                        #   forestMaterials, forestPreferences
│       ├── components/cursor/   # TorchCursor (the landing page's small bronze-and-gold torch cursor with a faint light: looks, labels; no trail; desktop only), cursorBus (the label a 3D place gives the cursor)
│       ├── components/forestPath/ # The trainee learning path: ForestPathMap (course cards top to bottom; the snake rests by a golden apple, explores a loop clear of the cards, eats and grows after a saved completion), ForestScenery, forestPathLayout (pointAt)
│       ├── components/learn/    # The lesson page parts: VideoBlock (YouTube or Vimeo after Play video), MaterialsBlock, FilePreviewModal, QuizForm, HandInForm, AssessmentFacts,
│       │                        #   CourseOutlineList, LessonActionBar
│       ├── components/learning/ # learningIcons (ACTIVITY_ICONS)
│       ├── components/courses/  # CourseCard, CourseArt (picture or drawn pines), CourseStatusTag, topicLooks
│       ├── components/home/     # SceneErrorBoundary (catches a 3D failure)
│       ├── components/auth/     # LoginForm, AcceptInviteForm, InviteDetails, AuthProvider, RequireAuth, RequireRole (403 panel), StaffRedirect (staff to the workspace)
│       ├── components/portal/   # LoadError (the other portal parts were replaced by the workspace in 4.41)
│       ├── components/resources/ # ResourceCard, ResourceFilters, AddResourceForm, RemoveResourceModal, PersonalResources (from the trainer and manager)
│       ├── components/profile/  # ProfileHeader, TrainingSummary, StatTile, EnrollmentItem, CertificateItem, PersonCard
│       ├── components/ui/       # UI kit: Button, Input, PasswordInput, Textarea, Select, Checkbox,
│       │                        #   RadioCard, Card, Badge, Avatar, Alert, Modal, Spinner, FilePicker (file field with a drop area; StaffFilePicker is its staff look),
│       │                        #   EmptyState, ProgressBar, Tabs (+ index.js)
│       └── pages/               # Home (the forest journey), Login, AcceptInvite, ForgotPassword, ResetPassword (real API), Dashboard, Courses, CourseDetails, Learn (lesson page), Resources, Profile, MyPath, NotFound, Error, UiKit (dev only);
│                                #   pages/workspace/: WorkspaceOverview, Users, Trainees, TraineeProfile (6 tabs), PathEditor, Trainers, Managers, Courses (+ courses/: ManagedCoursesView,
│                                #   CourseNew, Course, CourseEditor, CoursePreview), CourseBuilder, Paths, Groups, Group, GroupAssign (wizard), Assignments, Reviews, Review, Resources,
│                                #   Departments, Invitations, Reports, Settings
├── backend/                     # Phase 2 Express API (CommonJS, Express 5, Mongoose 9, Jest): src/{config,routes,controllers,services,models,middleware,validators,utils,jobs}, scripts/, tests/;
│                                #   .env.example (committed, commented), .env (git-ignored, real keys); Phase 0 done: env check, db, proxyGuard, originCheck, errors, GET /api/health; Phase 1 done: 13 models, create-admin, seed; Phase 2 done: auth, sessions, invites, emails, rate limits; Phase 3 done: admin users, departments, teams, roles, settings, trainer history, groups (+ Group model), staff lists, audit log; Phase 4 done: course builder (/api/manage/courses: drafts, publish, modules, activities, materials); Phase 5 done: files (/api/files: presigned Backblaze B2 uploads, first-bytes check; memory storage without B2 keys; npm run storage-cors sets the bucket CORS rule), course pictures and file materials, library links, trainee resources; Phase 6 done: enrollments (one, bulk, group), learning paths (draft, publish, 409 PATH_CHANGED), path lock (403 COURSE_LOCKED), catalogue, course page, assignment lists, workspace catalogue, path templates (src/data/pathTemplates.json), dates in APP_TIMEZONE; Phase 7 done: course learning (/api/activities: open, video heartbeats, complete with server checks), quiz tries and extra attempts, submissions and reviews (/api/submissions; admins review, D8), certificates, profile, learner home, demo reset (not in production); Phase 8 done: supervision, workspace overview, reports, notifications (no bell, D7), daily jobs (src/jobs: reminders, clean-up; JOBS_ENABLED, npm run jobs) (README.md).
│                                #   Phase 9 done: the React app calls every endpoint; Phase 10 prepared (render.yaml, client/functions/api/[[path]].js)
├── postman/                     # Postman collection, local environment, production environment (Phase 10: fill baseUrl and appOrigin)
├── render.yaml                  # Render Blueprint of the whole site (builds client/, runs backend/ with SERVE_CLIENT=true, secrets with sync: false); see docs/guides/deployment-guide.md
├── docs/                        # doc-superpowers documentation + .doc-index.json
│   ├── SkillForge-Project-Documentation.pdf  # everything in one PDF
│   ├── SkillForge-App-Walkthrough.pdf        # 36-page guide: each page, its routes, how the app works
│   ├── SkillForge-Project-Summary.pdf        # 22-page short version of the full documentation PDF
│   ├── SkillForge-Presentation-Script.pdf    # 9-page script to present the project, with a demo
│   ├── SkillForge-Code-Explained.pdf         # 143 pages: every file block by block, in build order, routes, workflows
│   ├── SkillForge-Backend-Explained.pdf      # 117 pages: every backend file (src, scripts, tests) in build order, Phases 0–8
│   ├── SkillForge-Basic-Design-Skill.pdf     # 19 pages: the minimalist staff workspace look (skills, theme, techniques, kit, rules)
│   ├── basic-design-skill.md    # source of the design PDF; screenshots in guides/images/design/
│   ├── features.md, features.pdf # every feature of each role (trainee, trainer, manager, admin), who can do what; demo-accounts.md (the demo logins)
│   ├── feature-tour.md → SkillForge-Feature-Tour.pdf  # 56 pages: every page by role, a screenshot and a few plain words each; screenshots in guides/images/tour/
│   ├── simple-guide.md → SkillForge-Simple-Guide.pdf  # 22 pages: the main pages of each role, one screenshot and a few plain words each
│   ├── SkillForge-Components.pptx  # 13-slide deck: the components and how they work (stack, architecture, frontend start-up and layers, middleware, routes → controllers → services → models, services, data, files/email/jobs, one click end to end, security); built by tools/build-deck.cjs (4.75)
│   ├── guides/demo-guide.md → SkillForge-Demo-Guide.pdf  # 30 pages: how to explain and present the project in a live demo (story, setup, a 15-minute plan with show/do/say per role, plain-word explanations, recovery, questions, cheat sheet; 4.74); screenshots in guides/images/demo/
│   ├── guides/data-and-technology.md → SkillForge-Data-and-Technology-Guide.pdf  # 57 pages: every technology, where each piece of data is stored (regions, collections, how long), who sees it, how people are notified, the course assignment step by step (4.71); email pictures in guides/images/data/
│   ├── guides/                  # app-walkthrough.md, project-summary.md, presentation-script.md, code-explained.md, backend-explained.md (sources of the guide PDFs);
│   │                            #   backend-api-reference.md (every endpoint), deployment-guide.md (Atlas, Backblaze B2, Brevo, Render, Pages, first admin, smoke test)
│   ├── study-guide.md           # the study reference: parts, routes, database, call flows, the invite ("signup") flow, topics to study
│   ├── project-history.md       # process and prompt log
│   ├── course-files/            # documents written for courses (ui-ux/*.md, cover.html) and build-course-files.mjs (→ PDFs and the course picture in ui-ux/out/, uploaded to B2 by tools/demo-content/seed-uiux.mjs: 4.70)
│   └── tools/                   # build-pdf.mjs (all docs), build-guide-pdf.mjs (walkthrough, summary, script, code, backend, design, features, tour, simple, data, demo); demo-content/ (real course content and the script that loads it through the API: 4.69)
└── .claude/skills/              # doc-superpowers, document-specialist-skill (git clones); 18 UI/motion skills
                                 #   from emilkowalski/skills (emil-design-eng, animate, choreograph, review-animations ...);
                                 #   react-three-fiber (project skill written from the pmndrs docs); 8 GSAP skills (greensock/gsap-skills);
                                 #   motion-animate (motiondivision/ai-kit); ui-ux-pro-max (local design search, node scripts/search.mjs);
                                 #   13 three.js skills (CloudAI-X/threejs-skills: threejs-lighting, -materials, -shaders, -performance, -react-three-fiber ...);
                                 #   8 motionstack skills (discover-dmc/motionstack: modern-web-design, motion-framer, lightweight-3d-effects, web3d-integration-patterns,
                                 #   threejs-webgl, scroll-reveal-libraries, motionstack-gsap-scrolltrigger, motionstack-react-three-fiber)
```

## Commands

- `npm run dev` / `npm run build` / `npm run preview` (in `client/`)
- `npm run create-admin` (the first admin) / `npm run seed` (demo users, development only; `-- --add` beside existing people, `-- --reset` deletes people first) (in `backend/`)
- `npm run set-password -- --email <address>` (a new random password for one account) / `-- --demo` (for the demo accounts; write them in `docs/demo-accounts.md`, never in the code) (in `backend/`)
- `npm run dev` / `npm start` / `npm test` (in `backend/`): the API on http://localhost:4000 (needs `backend/.env`); tests use an in-memory MongoDB. Run the client at the same time: Vite proxies `/api` to port 4000
- `/doc-superpowers audit` - find docs made stale by code changes
- `/doc-superpowers update` - apply audit fixes
- `/doc-superpowers diagram` - re-render Mermaid diagrams to PNG
- `node docs/tools/build-pdf.mjs` - rebuild the one-PDF documentation (run in the project folder, not in `client/`)
- `node docs/tools/build-guide-pdf.mjs [walkthrough|summary|script|code|backend|design|features|tour|simple|data|demo]` - rebuild the walkthrough (36 pages), summary (22 pages), presentation script (9 pages), code explained (143 pages), backend explained (117 pages) and basic design skill (19 pages) PDFs (same folder; render the walkthrough diagrams first with `doc-tools.sh diagram render docs/guides/app-walkthrough.md`)

## Key Files

| File | Purpose |
|------|---------|
| `client/src/routes/router.jsx` | All routes; add new pages here |
| `client/src/index.css` | Brand tokens and `container-page`, `btn`, `btn-primary`, `btn-outline` |
| `client/src/tokens.css` | The private colour tokens (`--sf-*`, imported by `index.css`): colours with no Tailwind token (button hovers, topic bands, the path drawing, the sky of the plain world) |
| `client/src/components/layout/Navbar.jsx` | Navigation of the public pages (home, 404) and mobile menu |
| `client/src/components/layout/AppSidebar.jsx` | Navigation of the logged-in pages: links by role, drawer below 1024px |
| `client/src/constants/portal.js` | `ROLE_HOME` (the page after login), `PEOPLE_LIST` (the people list of each staff role), `homePathOf(user)` |
| `client/src/components/ui/index.js` | UI kit exports; showcase at `localhost:5173/ui-kit` |
| `client/src/services/authService.js` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET/POST /api/invites/:token`; the session is the httpOnly cookie (no token in the browser) |
| `client/src/services/resourceService.js` | `GET/POST /api/resources`, `DELETE /api/resources/:id` (the library; the server applies the role and department rules) |
| `docs/workflows/learning-resources.md` | Learning resources page, session, access rules, planned API, file storage (Backblaze B2) |
| `client/src/services/courseLearningService.js` | `GET /api/courses/:id/learning`, open, video opened, heartbeats (`sendVideoProgress`, V1), complete with evidence (the server checks reading time, watch time, quiz answers, hand-ins), demo reset (dev only). Credit only for checked work; no animation gives credit |
| `client/src/services/courseService.js` | `GET /api/courses` (catalogue in path order with `pathStatus`), `GET /api/courses/:id` (outline, notices, due dates; 403 `COURSE_LOCKED`) |
| `client/src/components/world/WorldBackdrop.jsx` | The animated island world behind the trainee pages; pages pick their island with `useWorldStation(id)` (ids in `worldStations.js`); colours in `WORLD_COLORS` (`toon.js`); staff get a still green |
| `client/src/components/forest/ForestJourney.jsx` | The forest homepage: the scroll story (GSAP ScrollTrigger), snap, control bar, jumps, the plain page for reduce motion and no WebGL |
| `client/src/components/forest/forestStory.js` | The three acts and six capability places of the homepage (light, mood, panel side), the serpent cameos, the path, the story steps and times, and the panel links of each role |
| `client/src/components/forest/FloatingFeaturePanel.jsx` | A feature panel and its scroll-tied stage transition (clip-path, masked headline, preview from the side); the stage timeline must stay exactly 1 long |
| `client/src/components/forest/SerpentCameos.jsx` | The serpent's three short cameos (hero peek, cross, glimpse) in foliage clumps; hidden while a panel shows |
| `client/src/components/landing/LandingNav.jsx` | The landing page navbar (only on `/`): wordmark, section links through `landingJump`, main button, phone menu |
| `docs/workflows/forest-homepage.md` | The homepage: design (palette, type), page structure, the forest (places, cameos, camera, mood, timeline, feature transitions), controls, links, the torch cursor, fallbacks |
| `client/src/components/cursor/TorchCursor.jsx` | The landing page's torch cursor (replaced the apple in 4.45): desktop only, `data-cursor-label` / `data-cursor-cta` labels, a faint light, no trail, one rAF loop with no React state, gone on every other page; the serpent never follows it |
| `client/src/layouts/StaffLayout.jsx` | The workspace frame of Admin, Manager and Trainer: the deep forest green sidebar, the white top bar; `staff-ui` (in `index.css`) maps the zinc and emerald scales to the workspace palette |
| `client/src/pages/MyPathPage.jsx` | The trainee learning path (`/path`): course cards from top to bottom (`components/forestPath/`), gold for completed, emerald for current, sage for upcoming; the snake explores and eats the golden apple after a saved completion |
| `client/src/pages/LearnPage.jsx` | The lesson page (`/courses/:courseId/learn/:activityId`): what you will learn, video, reading, materials, quiz or hand-in, the action bar with the checks |
| `client/src/services/attemptGrantService.js` | `GET /api/users/:id/locked-assessments`, `POST /api/users/:id/assessments/:activityId/attempts` (staff on the trainee profile, Assessments tab) |
| `docs/workflows/trainee-learning.md` | The trainee experience: dashboard, learning path, course page, lesson page, checks, attempts, final assessment, personal resources |
| `docs/workflows/course-ladder.md` | Retired in 4.41 (kept as a record): the old course ladder and course map |
| `client/src/services/profileService.js` | `GET /api/users/:id/profile` (numbers, enrollments, certificates; the server decides who may see it) |
| `client/src/services/inviteService.js` | `GET/POST /api/invites`, `/invites/bulk`, `/invites/options`, resend, `DELETE /api/invites/:id` (admins; managers for their own team, D14) |
| `client/src/services/userService.js` | `GET /api/users?role=trainer`, `GET /api/users?role=manager`, `PATCH /api/users/:userId/trainer` (the trainee's manager or an admin; with an instruction for the trainer) |
| `client/src/services/enrollmentService.js` | Assignable courses and trainees, one and bulk assignments, assignment lists (`/api/users/:userId/enrollments`, `/api/enrollments/bulk`, `/api/assignments`) |
| `client/src/services/courseBuilderService.js` | `/api/manage/courses/...`: courses (draft, published, archived), modules, lessons, assessments, materials. Every change goes to the server's draft; `publishCourse` applies it, `discardDraft` drops it; thumbnails and file materials upload with `saveFile` first, then send the `fileId` |
| `client/src/pages/workspace/courses/CourseEditorPage.jsx` | The two-panel course editor: outline left, editor right, `?section=` in the address; Save draft, Preview, Discard, Publish; asks before it drops unsaved edits |
| `client/src/layouts/StaffLayout.jsx` | The Management Workspace frame (no 3D world, no animation); role links in `components/staff/StaffSidebar.jsx` (`WORKSPACE_NAV`), breadcrumbs from the routes' `handle.crumb` |
| `docs/basic-design-skill.md` | How the staff workspace got its minimalist look: the skills behind it, the forest green and champagne gold tokens, the `staff-ui` scale mapping, type, layout, the staff kit, states, no motion, accessibility, a recipe for a new staff page; builds `docs/SkillForge-Basic-Design-Skill.pdf` |
| `docs/workflows/management-workspace.md` | The Management Workspace: navigation by role, routes, admin, manager and trainer tasks, profile tabs, resources, paths, groups, reports, settings, delete rules |
| `client/src/services/submissionService.js` | `GET /api/submissions`, `/:id`, `POST /:id/review`: hand-ins of assignments, practical tasks and short-answer quizzes; trainer review (pass or return) |
| `docs/workflows/course-management.md` | Course builder, files, assignments, reviews, supervision, admin rules and the planned API |
| `docs/workflows/roles-and-assignments.md` | Roles and rules, 403/404 rules, saved tables, invite and assignment API, portal pages, demo teams |
| `docs/workflows/profile-and-training-progress.md` | Profile and People pages, progress rules, demo data, planned API |
| `docs/adr/ADR-008-learning-resources-links-first-storage-later.md` | Why links first, file storage later (provider changed from Supabase to R2 by ADR-010, then to Backblaze B2 by ADR-012), session moved forward from Step 7 |
| `docs/adr/ADR-010-backend-stack-mongodb-r2-brevo.md` | Backend stack: Express 5, MongoDB Atlas + Mongoose, Cloudflare R2 (storage part superseded by ADR-012), Brevo, Jest; Render + Cloudflare Pages |
| `docs/adr/ADR-012-backblaze-b2-replaces-cloudflare-r2.md` | Why Backblaze B2 (free 10 GB, no card, S3-compatible: the same SDK code) replaced Cloudflare R2 (asks for a payment method) |
| `docs/adr/ADR-011-invite-only-single-company-same-origin-api.md` | Invite-only (account made only on accept), activation and account emails, one company, same-origin `/api` through a Pages Function proxy, server-side session cookie, independent backend validation |
| `docs/workflows/authentication.md` | Login and invite flow, roles, validation rules, planned API, demo accounts and invites |
| `docs/adr/ADR-007-company-training-platform-scope.md` | Why SkillForge: invite-only, four roles, compliance reports instead of payments |
| `docs/plans/2026-12-06-phase-1-frontend-plan.md` | The 12 Phase 1 steps and their status |
| `docs/plans/2026-12-11-backend-audit-and-plan.md` | Backend audit and implementation plan (decisions D1–D5 and D14 confirmed; Phases 0–9 done, Phase 10 prepared; D8, D9, D10 decided): mock API contracts, collections, invitation flow, sessions and the same-origin proxy, permission matrix, Brevo and file storage (R2, now Backblaze B2), security fixes, folders, the 11-phase roadmap, open questions. Replaces `2026-12-10-phase-2-backend-plan.md` (kept as a record) |
| `docs/architecture/system-overview.md` | Architecture, tech stack, decisions |
| `docs/conventions.md` | Naming, styling, accessibility, Git rules |
| `docs/SkillForge-Project-Documentation.pdf` | All docs, the prompt log, the source code and this file in one PDF |
| `docs/guides/app-walkthrough.md` | Page-by-page guide: route map, page links, session, data flow, who can do what; builds `docs/SkillForge-App-Walkthrough.pdf` |
| `docs/guides/project-summary.md` | The 22-page summary of all docs; builds `docs/SkillForge-Project-Summary.pdf`. Update it when a step changes the facts it lists |
| `docs/guides/code-explained.md` | Every file of `client/src/` block by block in build order, the routes and the workflows; builds `docs/SkillForge-Code-Explained.pdf`. Update the file's part when you change a file |
| `docs/project-history.md` | Each prompt, what it did, problems and fixes; add an entry after each step |
| `backend/src/app.js` | The Express middleware chain in order: helmet, pino-http, proxyGuard, `/api/dev-storage` (memory storage only, never production), json (100 KB), cookies, originCheck, `/api` routes, notFound, errorHandler. No `cors` (same origin) |
| `backend/src/middleware/clientSite.js` | With `SERVE_CLIENT=true` the API also sends the website (`client/dist`) with the headers of `client/public/_headers`; no proxy and no `PROXY_SECRET` (`docs/adr/ADR-013-one-render-service-serves-website-and-api.md`) |
| `backend/src/config/env.js` | Checks every environment variable at start-up with zod; errors name the variable, never its value |
| `backend/src/models/index.js` | Every Mongoose model and `syncAllIndexes()` (run at start-up). Quiz answers (`questions.answerIndex`) are hidden from every activity query unless it names them |
| `backend/src/services/invite.service.js` | Invitations: admin and manager (D14) rules, one-time links, emails after the commit, accept in one transaction |
| `backend/src/services/auth.service.js` | Login, password change, forgot and reset; sessions in `session.service.js`, cookie in `auth.controller.js` |
| `backend/src/services/productionCheck.service.js` | The production server does not start while the database has an active demo account (`@skillforge.dev`, public password) |
| `client/public/_headers` | Security headers of the live site, with the Content-Security-Policy: a new outside address (video, storage, API) must be added there |
| `backend/src/services/access.service.js` | Who may see whom on the backend (the copy of `accessRules.js`): `findVisibleUser` answers 404 for someone else's record |
| `backend/src/services/user.service.js` | Admin users: list, edit, deactivate (ends sessions), reactivate (email), delete only without history (`HISTORY_CHECKS`: later phases add their collections) |
| `backend/src/services/courseBuilder.service.js` | The course builder (the mock's 23 functions): every change goes to the `CourseDraft` (`changeDraft`, 409 `DRAFT_CHANGED`); publish in one transaction with the draft's ids; final assessment rules; another trainer's course is 404 |
| `backend/src/services/courseView.js` | One version of a course as a plain view (live or draft), numbering, publish problems, the list of changes, the builder answer (`toBuilderCourse`, with quiz answers for the builder only). Seams: `courseFiles.service.js` (built in Phase 5: course file rules), `courseUsage.service.js` (Phases 6–7) |
| `backend/src/services/file.service.js` | Files: start an upload (rules, signed link), complete (real size, first bytes), signed open and download links, delete, `registerFileAccess()` (each service that uses files says who may open them), `isFileUsed` / `releaseFiles` (plain driver queries: `strictQuery` drops unknown discriminator paths) |
| `backend/src/services/storage/index.js` | Picks the file storage from `STORAGE_PROVIDER`: `b2.provider.js` (Backblaze B2 through its S3 API; `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`) or `memory.provider.js` (development and tests, `/api/dev-storage`, never production) |
| `backend/src/services/traineeResource.service.js` | The resources for one trainee (PDF, video link, link): the mock's 6 functions; the library is `resource.service.js` |
| `backend/src/services/trainer.service.js` | `changeTrainer()`: `user.trainerId` and the `TrainerAssignment` history in one transaction; trainer history; `notifyTrainerChange()` emails the new trainer and the trainee |
| `backend/src/services/enrollment.service.js` | Assignments: one course, bulk (skipped trainees with a reason), group; assignable courses and trainees; assignment lists; one transaction per request (enrollments + path entries), `courseAssigned` emails after the commit |
| `backend/src/services/learningPath.service.js` | One learning path per trainee: `addPathEntries` (called by every assignment), path state and lock (`requireCourseOpen`, 403 `COURSE_LOCKED`), draft, publish (transaction), discard, templates. Reads never write a path; a lost save race is 409 `PATH_CHANGED` |
| `backend/src/services/enrollmentView.js` | Enrollment answers in the mock's shape: status from dates and progress, lookups, `trusted()` for query operators (`sanitizeFilter`) |
| `backend/src/services/catalogue.service.js` | The learner catalogue (`GET /api/courses`, `pathStatus`) and the course page (`GET /api/courses/:id`: 404 unless published or assigned, then the lock) |
| `backend/src/services/workspace.service.js` | `GET /api/workspace/catalogue` and `GET /api/workspace/trainees/:id` (trainer note, groups) |
| `backend/src/services/courseLearning.service.js` | The learner side of a course: learning state, open, video opened, heartbeats (`POST /activities/:id/progress`), complete (the server checks the evidence; one transaction with a conditional update, 409 `PROGRESS_CHANGED`), demo reset (not in production) |
| `backend/src/services/progress.service.js` | Saved activity progress: the outline, the current activity, due dates, `syncEnrollment` (the enrollment summary and the certificate, inside the caller's transaction), `recheckCourse` (after a publish) |
| `backend/src/services/submission.service.js` | Hand-ins and reviews: who may review (course trainer, the trainee's trainer or manager, admin: D8) and who may see; the queue, the review page, the review (transaction, 409 `ALREADY_REVIEWED`), the `submissionReviewed` email |
| `backend/src/services/attempts.service.js` | Tries of quizzes and hand-ins, locked assessments, one more attempt (`AttemptGrant`) |
| `backend/src/services/profile.service.js`, `learnerHome.service.js` | `GET /api/users/:id/profile` (numbers, certificates) and `GET /api/users/me/learning-home` (the trainee dashboard) |
| `backend/src/services/supervision.service.js` | `buildTraineeRows()` (the trainee rows of supervision, the workspace overview and the reports, in a fixed number of queries), "falling behind", `GET /api/supervision`, the activity history, the trainer overview |
| `backend/src/services/notification.service.js` | `notify()` / `notifyLater()`: every training email also saves a notification; the notification endpoints |
| `backend/src/jobs/index.js` | `runDailyJobs()`: reminders (due soon, overdue; unique keys), upload and invite clean-up; hourly in the API (`scheduler.js`), `npm run jobs`, `POST /api/admin/jobs/run` |
| `docs/guides/backend-api-reference.md`, `docs/architecture/backend-architecture.md` | Every backend endpoint; the backend architecture as built. Update them when an endpoint or a model changes |
| `docs/guides/backend-explained.md` | Every backend file block by block, in build order; builds `docs/SkillForge-Backend-Explained.pdf`. Update the file's part when you change a backend file |
| `docs/guides/deployment-guide.md`, `render.yaml`, `client/functions/api/[[path]].js` | Phase 10: the deployment steps; the Render Blueprint; the Pages Function that proxies `/api` to Render with `X-Proxy-Secret` (secrets `API_ORIGIN`, `PROXY_SECRET` on Pages only) |
| `docs/plans/inputs-needed.md` | What the project needs from the learner (keys, approvals, assumed decisions); update it after every phase |
| `backend/src/utils/dates.js` | "YYYY-MM-DD" days in `APP_TIMEZONE`: `startOfDay` (start date), `endOfDay` (due date), `todayText`, `calendarDaysBetween` |
| `client/src/services/passwordResetService.js` | Forgot and reset password (the first service on the real API) |
| `client/src/lib/apiClient.js` | `api.get/post/put/patch/delete`: fetch to `/api` on the same origin, the session cookie only, error body → `ApiError`; `onUnauthorized()` (AuthProvider logs the app out on a 401). Every service uses it |

## Conventions

- Locked stack: React 19, Vite 8, JavaScript (no TypeScript), Tailwind CSS 4 via `@tailwindcss/vite`, React Router 8 (`react-router`), lucide-react; `three` + `@react-three/fiber` only for lazy-loaded 3D scenes (the forest homepage and the trainee island world); `gsap` + `@gsap/react` for camera flights, the learning path (snake, eat-and-walk scene, gold trail) and the homepage timelines (ScrollTrigger from `gsap/ScrollTrigger`, part of the `gsap` package); `motion` (Motion for React, `motion/react`, inside `MotionConfig reducedMotion="user"`) for the navbar, page entrances, `Reveal` and dialogs; `@fontsource-variable/inter` for body text; `@fontsource-variable/fraunces` (an editorial variable serif) for headings, loaded in `main.jsx` (the italic axis only in `HomePage`). `@fontsource-variable/fredoka` is installed but no longer imported. Theatre.js is not used. Do not suggest alternatives. Explain any new package before adding it.
- Motion: follow the `emil-design-eng` skill. Use the `ease-out-strong` curve and the `enter`, `card-lift`, `dialog-enter`, `progress-fill` utilities from `index.css`; animate only transform/opacity; no `transition-all`; every animation has a reduced-motion path. No motion on keyboard actions or high-frequency UI (lists, tabs, menus).
- Extend `index.css` only with `@utility`, never `@layer components`. Keep the brand colours.
- Import with `@/...`. PascalCase components, one per file; camelCase functions.
- Build UI from the UI kit (`import { Button } from '@/components/ui'`); no copy-pasted class lists. Links styled as buttons use `buttonClasses()`. Components take `className` last through `cn()`.
- Pages get data only through `src/services/` functions (each calls `api` from `@/lib/apiClient`) that return Promises and throw `ApiError`; show loading, empty and error states. A service keeps its name and answer shape when the API changes behind it.
- Forms: react-hook-form + `zodResolver(schema)` (schemas in `src/schemas/`), `mode: 'onTouched'`, `noValidate`; map `ApiError.field` to `setError(field)`, else `setError('root.server')` shown in an `Alert`.
- New pages that most users do not open first: `lazy: lazyPage(() => import(...))` in `router.jsx`. Each page sets its own `<title>`.
- Compare roles with `ROLES.*` from `@/constants/roles`, never string literals. The value `employee` stays; the interface shows it as "Trainee". No public sign-up pages; new users come from admin invites.
- Nobody enrolls themselves: courses are mandatory or assigned by the trainee's manager or trainer. A completed course opens again for review only (`reviewOnly`: no timer, nothing saved); new work on it is refused (403 `COURSE_COMPLETED` on complete), so its scores and certificate never change. The demo reset exists only when `import.meta.env.DEV`.
- Only published courses can be assigned or listed for learners; a course is never assigned twice. Handed-in work (assignment, practical task, short-answer quiz) counts for the order at once, but the course completes only when the trainer passed all of it.
- Uploaded files go through `fileStorageService.saveFile()` (signed upload link to Backblaze B2, then complete); bodies send the `fileId`. The server decides who may open a file (`registerFileAccess()` in `backend/src/services/file.service.js`). Viewers use `SIGNED_LINK_QUERY` for signed links; downloads use `downloadFile()`.
- Trainees follow the learning path in order (`/path`; the server keeps the order and the lock in `backend/src/services/learningPath.service.js`): a course that is not reached yet answers 403 `COURSE_LOCKED`. A course card opens the course page; each item opens on the lesson page. Every course ends with a required final section (final quiz and final assignment). A quiz or a piece of work with no tries left waits for staff to give one more attempt.
- Server data through TanStack Query (`useQuery`/`useMutation`, keys in `queryKeys` from `@/lib/queryClient`). Logged-in user through `useAuth()`; pages that need a login go inside `RequireAuth` > `AppLayout`; role pages also go inside `RequireRole` (the services still check). Links to a role's home use `homePathOf(user)`, links to a people list use `PEOPLE_LIST`.
- Access rules live in the backend services (401 → 403 → 404); responses carry `permissions` flags that pages read. A 401 on any call logs the app out (`apiClient.onUnauthorized`). Never put a storage, email or database secret in the client: file storage goes through the API (ADR-008, ADR-010). Demo accounts have random passwords (never in the code); since 4.85 they also exist on the live site, the production server refuses only a demo account with a public password, and the login page never lists them.
- Accessible (labels, aria, focus-visible) and responsive from 360px. Grids whose children truncate text need `grid-cols-1` (`minmax(0,1fr)`), or they overflow at 360px.
- Every file in `client/src/` has line-by-line comments; keep them when you change code. Comments must not use bare Tailwind class words (`blur`, `invisible`, `visible`, `shrink`, `ring`): Tailwind scans comments and adds CSS for them.
- Training numbers (status, overdue, progress, certificate status) are made by the backend (`progress.service.js`, `enrollmentView.js`, `supervision.service.js`), never in pages.
- Teaching mode: one Phase 1 step at a time (goal, concepts, files, full code, explanation, backend note, verification, exercise), then stop for "Next".
- Staff pages (admin, manager, trainer) live under `/workspace` in `StaffLayout` and use `components/staff/` (links with `wsPath`, query keys `wsKeys`, filters with `useUrlFilters`): the forest-green and champagne-gold workspace look (since 4.45: a deep forest green sidebar, warm ivory pages, white panels, forest green headings, emerald main buttons, gold only for small accents; tokens `forest-*`, `ivory-50`, `gold-*`, `muted`, `line`). Keep writing staff UI with the `zinc` and `emerald` classes and the `staff-ui`, `staff-panel`, `sbtn*` and `sfield` utilities: `staff-ui` maps those scales to the palette, so do not add page-level colours. Red, amber and sky stay for warnings. No motion (hover only changes a colour), no 3D, no torch cursor. The full rules and a new-page recipe are in `docs/basic-design-skill.md`. The forest look below is for the trainee pages.
- Colours: one palette (forest green and champagne gold); there are no colour themes (added in 4.64, removed in 4.65). Write every colour as a token class (`bg-forest-900`, `text-gold-700`, `zinc`/`emerald` inside `staff-ui`) or `var(--color-*)`; never a colour value (`#286b50`, `rgb(40_107_80/…)`) in a class or style. A colour with no Tailwind token becomes a private `--sf-*` token in `client/src/tokens.css`. File fields use `FilePicker` / `StaffFilePicker`, never a bare `<input type="file">`.
- The forest look (trainee pages, since 4.46; see `docs/workflows/trainee-learning.md#design`): every page calls `useWorldStation(id)` (islands in `components/world/worldStations.js`), uses `GroveHeader` for its h1 and floats `toon-panel` panels over the animated island world (no opaque page backgrounds). Change the world's look only through colours (`WORLD_COLORS`, materials, lights); keep its geometry and movement. Palette: deep forest, emerald, sage, ivory, champagne gold; serif headings; thin edges and soft shadows; no thick outlines, no heavy glass. Sections may use `Reveal`; staff on My training get no 3D and no motion. The lesson and quiz pages stop and cover the world. The snake and the gold trail only show progress the service already saved; they never mark work complete. The path snake explores a loop that never covers a card. No notifications or personal settings exist, so do not invent them (the colour themes of 4.64 were removed in 4.65).
- The homepage is the exception: a premium, editorial page (the `lux` utilities: deep green `pine-*`, ivory text, champagne used a little, Fraunces headlines, Inter text; no cartoon look, no neon, no heavy glass) over the deep green 3D forest (`useWorldStation('forest')`, its own lazy 3D scene, the headline as h1). Its own `LandingNav` and `LandingFooter`. Eight sections in order: hero, introduction, capabilities, how it works, three acts of places (learning, training, supervision), final call; section step heights must match `STEP` in `forestStory.js`. Only real capabilities. It is an interactive website, not a film or a game: a short opening, no scores, no player controls, no tour, no sound. The forest is the identity; the serpent is a side character that shows only in the cameos of `CAMEOS` (never while a panel shows, never following the camera or the cursor, never over text). The scroll drives one GSAP timeline; 3D code (three.js) stays out of the main file. Reduce motion, no WebGL or a very weak device gives the plain page with the same sections and panels. Every panel links to a real page. The torch cursor exists only on this page and only with a mouse (`useFinePointer`); mark new labelled areas with `data-cursor-label` (and `data-cursor-cta` for a main button); never use it on app pages or forms; no trail or particles.
- Every step ends with a docs update; docs use the STE100 voice (document-specialist). Then add a prompt log entry to `docs/project-history.md` and rebuild the PDF.
