# SkillForge

Company training platform (first named EduNova): training for every role in a company, such as HR policies, full stack, AI, security and leadership. Four roles: Trainee (stored as `employee`), Manager, Trainer, Admin. Accounts are invite-only (no public sign-up); compliance reports replace payments (ADR-007). Phase 1 is a React SPA in `client/` on mock data; a Node/Express + PostgreSQL/Prisma API comes in Phase 2, so mock data and service functions must match real REST responses.

## Quick Start

```bash
cd client          # every npm command runs here, never in the repo root
npm ci             # exact versions from package-lock.json
npm run dev        # http://localhost:5173
npm run build      # production build in client/dist/
```

Requires Node 22.22+ (React Router 8).

## Directory Structure

```
skillforge/                     # Project folder and Git root (first named edunova/)
├── client/                      # Phase 1 React SPA (skillforge-client)
│   ├── vite.config.js           # react + tailwindcss plugins, @ -> src alias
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
│       ├── lib/                 # cn(), wait(ms), queryClient + queryKeys, workspaceKeys (wsKeys, all start with 'ws'), downloadCsv, sessionToken, linkProviders, dates (date-fns), mockDb (localStorage tables), webgl (hasWebGL)
│       ├── hooks/               # useFinePointer (a mouse or trackpad: the torch cursor), useUrlFilters (page filters in the address), useFieldIds (form field ids), useAuth (session: status, user, signIn, signOut), usePrefersReducedMotion, useWorldStation (fly the camera to a page's island)
│       ├── context/             # authContext.js (session), worldContext.js (the island on screen)
│       ├── constants/           # roles.js (ROLES, ROLE_LABELS: 'employee' shows as "Trainee"), resources.js (types, topics, statuses), training.js (sources, ASSIGN_REQUEST_TEXT),
│       │                        #   invites.js (statuses, 7-day links), portal.js (ROLE_HOME: staff go to /workspace, PEOPLE_LIST, homePathOf), workspace.js (wsPath: every workspace address), learning.js (activity types incl. practical, XP, learner levels, validation rules),
│       │                        #   courses.js (course status and levels, material kinds, FILE_RULES, question kinds, hand-in formats, review states, priorities, trainee resource categories)
│       ├── data/                # careerTracks (17 role paths), pathCourses (145 courses), pathProgress; mock users (10, two teams, trainerId; one demo button per role, DEMO_PASSWORD), invites, departments, resources (39 checked links),
│       │                        #   courses, enrollments (dueDate, assignedById), certificates, courseActivities (a final assessment chapter in every course, from finalAssessments.js), attemptGrants (extra tries from staff);
│       │                        #   submissions, traineeResources; users (employeeId), departments, invites, enrollments, certificates, courses, chapters and activities
│       │                        #   are saved in localStorage (mockDb); uploaded files are in IndexedDB (fileStorageService)
│       ├── services/            # ApiError, mockSession (requireRequestUser), accessRules (who sees and changes whom), authService, resourceService,
│       │                        #   inviteService (admin invites: one, bulk, resend, cancel), userService (trainers, managers, assign trainer), enrollmentService (assign course),
│       │                        #   departmentService, fileStorageService (IndexedDB files, access rules), profileService, learningPathService,
│       │                        #   courseBuilderService (courses, modules, activities, materials), submissionService (hand-ins, trainer review),
│       │                        #   traineeResourceService (PDFs, video links and links for one trainee; edit), supervisionService (directory, falling behind, activity history),
│       │                        #   adminUserService (edit, deactivate, delete only without history), organisationService (departments, teams, roles), validate (parseBody),
│       │                        #   courseService (catalogue, course details, dashboard, course ladder), courseLearningService (activities: open, complete with checks, attempts, video opened, demo reset), learnerHomeService (trainee dashboard), attemptGrantService (locked assessments, one more attempt),
│       │                        #   courseLadder (course order and 403 COURSE_LOCKED for trainees; the 3D ladder is retired), trainingPathService (personalized paths, drafts, templates), groupService,
│       │                        #   workspaceService (role overview, catalogue, staff lists, trainee profile extras), reportService (report tables), settingsService (invite days,
│       │                        #   falling-behind days; currentSettings() for other services), enrollmentRows (enrollment row helpers)
│       │                        #   (+ activityProgressStore: saved completions) - Promise + latency
│       ├── schemas/             # zod schemas (authSchemas, resourceSchemas, inviteSchemas, enrollmentSchemas, courseBuilderSchemas,
│       │                        #   submissionSchemas, traineeResourceSchemas (pdf, video, link), adminSchemas, settingsSchemas, pathSchemas, groupSchemas); services check them again
│       ├── layouts/             # PublicLayout (Navbar + Outlet + Footer: 404, ui-kit; LandingNav + LandingFooter on "/"), AppLayout (role sidebar + Outlet: the forest-look logged-in pages; page transition for trainees only), AuthLayout (two columns),
│       │                        #   StaffLayout (the Management Workspace of admin, manager and trainer: top bar with My training, StaffSidebar, Breadcrumbs, no 3D world, no animation)
│       ├── components/staff/    # The plain staff kit (index.js): StaffButton, staffButtonClasses, TextField, TextAreaField, SelectField, CheckboxField, StaffField, Panel, PageHeader,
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
│       ├── components/auth/     # LoginForm, AcceptInviteForm, InviteDetails, DemoAccounts, AuthProvider, RequireAuth, RequireRole (403 panel), StaffRedirect (staff to the workspace)
│       ├── components/portal/   # LoadError (the other portal parts were replaced by the workspace in 4.41)
│       ├── components/resources/ # ResourceCard, ResourceFilters, AddResourceForm, RemoveResourceModal, PersonalResources (from the trainer and manager)
│       ├── components/profile/  # ProfileHeader, TrainingSummary, StatTile, EnrollmentItem, CertificateItem, PersonCard
│       ├── components/ui/       # UI kit: Button, Input, PasswordInput, Textarea, Select, Checkbox,
│       │                        #   RadioCard, Card, Badge, Avatar, Alert, Modal, Spinner,
│       │                        #   EmptyState, ProgressBar, Tabs (+ index.js)
│       └── pages/               # Home (the forest journey), Login, AcceptInvite, Dashboard, Courses, CourseDetails, Learn (lesson page), Resources, Profile, MyPath, NotFound, Error, UiKit (dev only);
│                                #   pages/workspace/: WorkspaceOverview, Users, Trainees, TraineeProfile (6 tabs), PathEditor, Trainers, Managers, Courses (+ courses/: ManagedCoursesView,
│                                #   CourseNew, Course, CourseEditor, CoursePreview), CourseBuilder, Paths, Groups, Group, GroupAssign (wizard), Assignments, Reviews, Review, Resources,
│                                #   Departments, Invitations, Reports, Settings
├── docs/                        # doc-superpowers documentation + .doc-index.json
│   ├── SkillForge-Project-Documentation.pdf  # everything in one PDF
│   ├── SkillForge-App-Walkthrough.pdf        # 37-page guide: each page, its routes, how the app works
│   ├── SkillForge-Project-Summary.pdf        # 21-page short version of the full documentation PDF
│   ├── SkillForge-Presentation-Script.pdf    # 9-page script to present the project, with a demo
│   ├── SkillForge-Code-Explained.pdf         # 151 pages: every file block by block, in build order, routes, workflows
│   ├── guides/                  # app-walkthrough.md, project-summary.md, presentation-script.md, code-explained.md (sources of the guide PDFs)
│   ├── project-history.md       # process and prompt log
│   └── tools/                   # build-pdf.mjs (all docs), build-guide-pdf.mjs (walkthrough, summary, script, code)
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
- `/doc-superpowers audit` - find docs made stale by code changes
- `/doc-superpowers update` - apply audit fixes
- `/doc-superpowers diagram` - re-render Mermaid diagrams to PNG
- `node docs/tools/build-pdf.mjs` - rebuild the one-PDF documentation (run in the project folder, not in `client/`)
- `node docs/tools/build-guide-pdf.mjs [walkthrough|summary|script|code]` - rebuild the walkthrough (37 pages), summary (21 pages), presentation script (9 pages) and code explained (151 pages) PDFs (same folder; render the walkthrough diagrams first with `doc-tools.sh diagram render docs/guides/app-walkthrough.md`)

## Key Files

| File | Purpose |
|------|---------|
| `client/src/routes/router.jsx` | All routes; add new pages here |
| `client/src/index.css` | Brand tokens and `container-page`, `btn`, `btn-primary`, `btn-outline` |
| `client/src/components/layout/Navbar.jsx` | Navigation of the public pages (home, 404) and mobile menu |
| `client/src/components/layout/AppSidebar.jsx` | Navigation of the logged-in pages: links by role, drawer below 1024px |
| `client/src/constants/portal.js` | `ROLE_HOME` (the page after login), `PEOPLE_LIST` (the people list of each staff role), `homePathOf(user)` |
| `client/src/components/ui/index.js` | UI kit exports; showcase at `localhost:5173/ui-kit` |
| `client/src/services/authService.js` | Mock login + invite accept shaped like `POST /api/auth/login`, `GET/POST /api/invites/:token`; throws `ApiError` |
| `client/src/services/resourceService.js` | Mock `GET/POST /api/resources`, `DELETE /api/resources/:id`; access rules by role and department |
| `docs/workflows/learning-resources.md` | Learning resources page, session, access rules, planned API, Supabase plan |
| `client/src/services/learningPathService.js` | Mock career track API (the career quest page is retired; the services still use the tracks) |
| `client/src/services/courseLearningService.js` | Mock course learning API: learning state, open and complete an activity (checks reading time, watch time, quiz answers, assignment text), demo reset. Credit only for checked work; no animation gives credit |
| `client/src/services/courseService.js` | Mock `GET /api/courses`, `GET /api/courses/:id`, `GET /api/users/me/dashboard`: catalogue in journey order with `pathStatus`, outline, notices, recent activity, due dates |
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
| `client/src/services/attemptGrantService.js` | Mock locked assessments and "one more attempt" (staff on the trainee profile, Assessments tab) |
| `client/src/services/courseLadder.js` | Course order (completed, then due date, then assigned date) and `requireLadderReached` (403 `COURSE_LOCKED`); the 3D ladder UI is retired |
| `docs/workflows/trainee-learning.md` | The trainee experience: dashboard, learning path, course page, lesson page, checks, attempts, final assessment, personal resources |
| `docs/workflows/course-ladder.md` | Retired in 4.41 (kept as a record): the old course ladder and course map |
| `client/src/services/activityProgressStore.js` | Saved activity completions in localStorage; first use starts from the enrollment's `completedLessonCount`; each completion updates the enrollment |
| `client/src/services/profileService.js` | Mock `GET /api/users/:id/profile`, `GET /api/users` (filters role, departmentId, search; admin: all; manager: team; trainer: trainees) and `GET /api/admin/overview`; progress numbers |
| `client/src/services/accessRules.js` | The role rules every service calls: canViewProfile, peopleVisibleTo, canAssignTrainer, canAssignCourse, requireRole (403), findVisibleUser (404) |
| `client/src/services/inviteService.js` | Mock `GET/POST /api/invites`, `DELETE /api/invites/:id` (admin only) |
| `client/src/services/userService.js` | Mock `GET /api/users?role=trainer`, `GET /api/users?role=manager`, `PATCH /api/users/:userId/trainer` (the trainee's manager or an admin; with an instruction for the trainer) |
| `client/src/services/enrollmentService.js` | Mock `GET /api/users/:userId/assignable-courses`, `POST /api/users/:userId/enrollments` (the trainee's manager or trainer) |
| `client/src/services/courseBuilderService.js` | Mock course builder API: courses (draft, published, archived), modules, lessons, assessments, materials. Every change goes to the course's draft (`courseDrafts.v1`); `publishCourse` applies it, `discardDraft` drops it; duplicate, file replace, safe file release, publish checks, no duplicate titles |
| `client/src/pages/workspace/courses/CourseEditorPage.jsx` | The two-panel course editor: outline left, editor right, `?section=` in the address; Save draft, Preview, Discard, Publish; asks before it drops unsaved edits |
| `client/src/layouts/StaffLayout.jsx` | The Management Workspace frame (no 3D world, no animation); role links in `components/staff/StaffSidebar.jsx` (`WORKSPACE_NAV`), breadcrumbs from the routes' `handle.crumb` |
| `docs/workflows/management-workspace.md` | The Management Workspace: navigation by role, routes, admin, manager and trainer tasks, profile tabs, resources, paths, groups, reports, settings, delete rules |
| `client/src/services/submissionService.js` | Mock submissions API: hand-ins of assignments, practical tasks and short-answer quizzes; trainer review (pass or return) |
| `docs/workflows/course-management.md` | Course builder, files, assignments, reviews, supervision, admin rules and the planned API |
| `docs/workflows/roles-and-assignments.md` | Roles and rules, 403/404 rules, saved tables, invite and assignment API, portal pages, demo teams |
| `docs/workflows/profile-and-training-progress.md` | Profile and People pages, progress rules, demo data, planned API |
| `docs/adr/ADR-008-learning-resources-links-first-storage-later.md` | Why links first, Supabase Storage later, session moved forward from Step 7 |
| `docs/workflows/authentication.md` | Login and invite flow, roles, validation rules, planned API, demo accounts and invites |
| `docs/adr/ADR-007-company-training-platform-scope.md` | Why SkillForge: invite-only, four roles, compliance reports instead of payments |
| `docs/plans/2026-12-06-phase-1-frontend-plan.md` | The 12 Phase 1 steps and their status |
| `docs/plans/2026-12-10-phase-2-backend-plan.md` | Phase 2 backend plan (waiting for review): audit, Express + MongoDB/Mongoose + R2 + email, collections, permission matrix, endpoints, phases, open questions. Replaces the PostgreSQL/Prisma and Supabase plan once approved (ADR-010) |
| `docs/architecture/system-overview.md` | Architecture, tech stack, decisions |
| `docs/conventions.md` | Naming, styling, accessibility, Git rules |
| `docs/SkillForge-Project-Documentation.pdf` | All docs, the prompt log, the source code and this file in one PDF |
| `docs/guides/app-walkthrough.md` | Page-by-page guide: route map, page links, session, data flow, who can do what; builds `docs/SkillForge-App-Walkthrough.pdf` |
| `docs/guides/project-summary.md` | The 21-page summary of all docs; builds `docs/SkillForge-Project-Summary.pdf`. Update it when a step changes the facts it lists |
| `docs/guides/code-explained.md` | Every file of `client/src/` block by block in build order, the routes and the workflows; builds `docs/SkillForge-Code-Explained.pdf`. Update the file's part when you change a file |
| `docs/project-history.md` | Each prompt, what it did, problems and fixes; add an entry after each step |

## Conventions

- Locked stack: React 19, Vite 8, JavaScript (no TypeScript), Tailwind CSS 4 via `@tailwindcss/vite`, React Router 8 (`react-router`), lucide-react; `three` + `@react-three/fiber` only for lazy-loaded 3D scenes (the forest homepage and the trainee island world); `gsap` + `@gsap/react` for camera flights, the learning path (snake, eat-and-walk scene, gold trail) and the homepage timelines (ScrollTrigger from `gsap/ScrollTrigger`, part of the `gsap` package); `motion` (Motion for React, `motion/react`, inside `MotionConfig reducedMotion="user"`) for the navbar, page entrances, `Reveal` and dialogs; `@fontsource-variable/inter` for body text; `@fontsource-variable/fraunces` (an editorial variable serif) for headings, loaded in `main.jsx` (the italic axis only in `HomePage`). `@fontsource-variable/fredoka` is installed but no longer imported. Theatre.js is not used. Do not suggest alternatives. Explain any new package before adding it.
- Motion: follow the `emil-design-eng` skill. Use the `ease-out-strong` curve and the `enter`, `card-lift`, `dialog-enter`, `progress-fill` utilities from `index.css`; animate only transform/opacity; no `transition-all`; every animation has a reduced-motion path. No motion on keyboard actions or high-frequency UI (lists, tabs, menus).
- Extend `index.css` only with `@utility`, never `@layer components`. Keep the brand colours.
- Import with `@/...`. PascalCase components, one per file; camelCase functions.
- Build UI from the UI kit (`import { Button } from '@/components/ui'`); no copy-pasted class lists. Links styled as buttons use `buttonClasses()`. Components take `className` last through `cn()`.
- Pages get data only through `src/services/` functions that return Promises (`wait()` latency) and throw `ApiError`; show loading, empty and error states.
- Forms: react-hook-form + `zodResolver(schema)` (schemas in `src/schemas/`), `mode: 'onTouched'`, `noValidate`; map `ApiError.field` to `setError(field)`, else `setError('root.server')` shown in an `Alert`.
- New pages that most users do not open first: `lazy: lazyPage(() => import(...))` in `router.jsx`. Each page sets its own `<title>`.
- Compare roles with `ROLES.*` from `@/constants/roles`, never string literals. The value `employee` stays; the interface shows it as "Trainee". No public sign-up pages; new users come from admin invites.
- Nobody enrolls themselves: courses are mandatory or assigned by the trainee's manager or trainer. A completed course is locked (403 `COURSE_COMPLETED`). The demo reset exists only when `import.meta.env.DEV`.
- Only published courses can be assigned or listed for learners; a course is never assigned twice. Handed-in work (assignment, practical task, short-answer quiz) counts for the order at once, but the course completes only when the trainer passed all of it.
- Uploaded files go through `fileStorageService` (IndexedDB in Phase 1). A service that owns files registers an access rule with `registerFileAccess()`.
- Trainees follow the learning path in order (`/path`; order and lock in `services/courseLadder.js`): a course that is not reached yet answers 403 `COURSE_LOCKED`. A course card opens the course page; each item opens on the lesson page. Every course ends with a required final section (final quiz and final assignment). A quiz or a piece of work with no tries left waits for staff to give one more attempt.
- Server data through TanStack Query (`useQuery`/`useMutation`, keys in `queryKeys` from `@/lib/queryClient`). Logged-in user through `useAuth()`; pages that need a login go inside `RequireAuth` > `AppLayout`; role pages also go inside `RequireRole` (the services still check). Links to a role's home use `homePathOf(user)`, links to a people list use `PEOPLE_LIST`.
- Mock services that need a login call `requireRequestUser()` first; access rules live in the service, responses carry `permissions` flags. Never put a Supabase key in the client: file storage goes through the API (ADR-008).
- Accessible (labels, aria, focus-visible) and responsive from 360px. Grids whose children truncate text need `grid-cols-1` (`minmax(0,1fr)`), or they overflow at 360px.
- Every file in `client/src/` has line-by-line comments; keep them when you change code. Comments must not use bare Tailwind class words (`blur`, `invisible`, `visible`, `shrink`, `ring`): Tailwind scans comments and adds CSS for them.
- Training numbers (status, overdue, progress, certificate status) are made in `profileService`, never in pages. Mock dates use `daysFromNow()`.
- Teaching mode: one Phase 1 step at a time (goal, concepts, files, full code, explanation, backend note, verification, exercise), then stop for "Next".
- Staff pages (admin, manager, trainer) live under `/workspace` in `StaffLayout` and use `components/staff/` (links with `wsPath`, query keys `wsKeys`, filters with `useUrlFilters`): the forest-green and champagne-gold workspace look (since 4.45: a deep forest green sidebar, warm ivory pages, white panels, forest green headings, emerald main buttons, gold only for small accents; tokens `forest-*`, `ivory-50`, `gold-*`, `muted`, `line`). Keep writing staff UI with the `zinc` and `emerald` classes and the `staff-ui`, `staff-panel`, `sbtn*` and `sfield` utilities: `staff-ui` maps those scales to the palette, so do not add page-level colours. Red, amber and sky stay for warnings. No motion (hover only changes a colour), no 3D, no torch cursor. The forest look below is for the trainee pages.
- The forest look (trainee pages, since 4.46; see `docs/workflows/trainee-learning.md#design`): every page calls `useWorldStation(id)` (islands in `components/world/worldStations.js`), uses `GroveHeader` for its h1 and floats `toon-panel` panels over the animated island world (no opaque page backgrounds). Change the world's look only through colours (`WORLD_COLORS`, materials, lights); keep its geometry and movement. Palette: deep forest, emerald, sage, ivory, champagne gold; serif headings; thin edges and soft shadows; no thick outlines, no heavy glass. Sections may use `Reveal`; staff on My training get no 3D and no motion. The lesson and quiz pages stop and cover the world. The snake and the gold trail only show progress the service already saved; they never mark work complete. The path snake explores a loop that never covers a card. No notifications or settings exist, so do not invent them.
- The homepage is the exception: a premium, editorial page (the `lux` utilities: deep green `pine-*`, ivory text, champagne used a little, Fraunces headlines, Inter text; no cartoon look, no neon, no heavy glass) over the deep green 3D forest (`useWorldStation('forest')`, its own lazy 3D scene, the headline as h1). Its own `LandingNav` and `LandingFooter`. Eight sections in order: hero, introduction, capabilities, how it works, three acts of places (learning, training, supervision), final call; section step heights must match `STEP` in `forestStory.js`. Only real capabilities. It is an interactive website, not a film or a game: a short opening, no scores, no player controls, no tour, no sound. The forest is the identity; the serpent is a side character that shows only in the cameos of `CAMEOS` (never while a panel shows, never following the camera or the cursor, never over text). The scroll drives one GSAP timeline; 3D code (three.js) stays out of the main file. Reduce motion, no WebGL or a very weak device gives the plain page with the same sections and panels. Every panel links to a real page. The torch cursor exists only on this page and only with a mouse (`useFinePointer`); mark new labelled areas with `data-cursor-label` (and `data-cursor-cta` for a main button); never use it on app pages or forms; no trail or particles.
- Every step ends with a docs update; docs use the STE100 voice (document-specialist). Then add a prompt log entry to `docs/project-history.md` and rebuild the PDF.
