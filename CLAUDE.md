# SkillForge

Company training platform (first named EduNova): training for every role in a company, such as HR policies, full stack, AI, security and leadership. Four roles: Employee, Manager, Trainer, Admin. Accounts are invite-only (no public sign-up); compliance reports replace payments (ADR-007). Phase 1 is a React SPA in `client/` on mock data; a Node/Express + PostgreSQL/Prisma API comes in Phase 2, so mock data and service functions must match real REST responses.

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
│       ├── main.jsx             # createRoot + QueryClientProvider + AuthProvider + WorldProvider (WorldBackdrop: the 3D world behind every page) + RouterProvider; Fredoka font
│       ├── index.css            # Tailwind 4: @theme brand + cartoon tokens (ink, paper, grass, sand, wood, sun, berry; warm slate), @utility btn, card, toon-panel, toon-sign, toon-tag, float-bob, world-page
│       ├── routes/router.jsx    # the one route table; lazyPage() pages; RequireAuth around /dashboard, /courses, /courses/:courseId, /path, /resources, /profile, /people;
│       │                        #   /play and /courses/:courseId/play redirect to the course pages; /ui-kit in dev only
│       ├── lib/                 # cn(), wait(ms), queryClient + queryKeys, sessionToken, linkProviders, dates (date-fns), mockDb (localStorage tables)
│       ├── hooks/               # useFieldIds (form field ids), useAuth (session: status, user, signIn, signOut), usePrefersReducedMotion, useWorldStation (fly the camera to a page's island)
│       ├── context/             # authContext.js (session), worldContext.js (the island on screen)
│       ├── constants/           # roles.js (ROLES, ROLE_LABELS), resources.js (types, topics, statuses), training.js, learning.js (activity types, XP, learner levels, validation rules)
│       ├── data/                # careerTracks (17 role paths), pathCourses (145 courses), pathProgress; mock users (8; one demo button per role, DEMO_PASSWORD), invites, departments, resources (39 checked links),
│       │                        #   courses, enrollments, certificates (dates relative to today), courseActivities (83 activities, 34 chapters)
│       ├── services/            # ApiError, mockSession (requireRequestUser), authService, resourceService,
│       │                        #   departmentService, fileStorageService (storage not connected), profileService, learningPathService,
│       │                        #   courseService (catalogue, course details, dashboard), courseLearningService (activities: open, complete with checks, demo reset)
│       │                        #   (+ activityProgressStore: saved completions) - Promise + latency
│       ├── schemas/             # zod schemas (authSchemas.js, resourceSchemas.js, activitySchemas.js)
│       ├── layouts/             # PublicLayout (Navbar + Outlet + Footer), AuthLayout (two columns)
│       ├── components/layout/   # Logo, Navbar, Footer, PageLoader
│       ├── components/world/    # The 3D cartoon world (R3F, lazy): WorldBackdrop, WorldCanvas, CameraDirector (GSAP flights), FloatingIsland, IslandLandmark,
│       │                        #   SnakeCharacter, WorldMascot, SkyDome, CloudLayer, PollenField, SunLight, WorldFallback (no WebGL), worldStations, toon;
│       │                        #   page UI: WorldSignboard (page title sign), StatSticker
│       ├── components/pathway/  # CoursePathway: the reusable 3D checkpoint path; the snake eats and grows only when the service's completed count goes up
│       ├── components/learning/ # ActivityModal + Lesson/Video/Quiz/Assignment activities, ActivityResult, ChapterLocation, BadgeGrid, ProgressRing, learningIcons
│       ├── components/courses/  # CourseCard, CourseStatusTag, topicLooks
│       ├── components/path/     # Career quest parts: GameHud, LevelStrip, QuestPanel, CourseMap, TrackExplorer, TrackCard (the path itself is CoursePathway)
│       ├── components/home/     # SceneErrorBoundary (catches a 3D failure)
│       ├── components/auth/     # LoginForm, AcceptInviteForm, InviteDetails, DemoAccounts, AuthProvider, RequireAuth
│       ├── components/resources/ # ResourceCard, ResourceFilters, AddResourceForm, RemoveResourceModal
│       ├── components/profile/  # ProfileHeader, TrainingSummary, StatTile, EnrollmentItem, CertificateItem, PersonCard
│       ├── components/ui/       # UI kit: Button, Input, PasswordInput, Textarea, Select, Checkbox,
│       │                        #   RadioCard, Card, Badge, Avatar, Alert, Modal, Spinner,
│       │                        #   EmptyState, ProgressBar, Tabs (+ index.js)
│       └── pages/               # Home, Login, AcceptInvite, Dashboard, Courses, CourseDetails, Resources, Profile, People, LearningPath, NotFound, Error, UiKit (dev only)
├── docs/                        # doc-superpowers documentation + .doc-index.json
│   ├── SkillForge-Project-Documentation.pdf  # everything in one PDF
│   ├── SkillForge-App-Walkthrough.pdf        # 30-page guide: each page, its routes, how the app works
│   ├── SkillForge-Project-Summary.pdf        # 20-page short version of the full documentation PDF
│   ├── SkillForge-Presentation-Script.pdf    # 9-page script to present the project, with a demo
│   ├── SkillForge-Code-Explained.pdf         # 127 pages: every file block by block, in build order, routes, workflows
│   ├── guides/                  # app-walkthrough.md, project-summary.md, presentation-script.md, code-explained.md (sources of the guide PDFs)
│   ├── project-history.md       # process and prompt log
│   └── tools/                   # build-pdf.mjs (all docs), build-guide-pdf.mjs (walkthrough, summary, script, code)
└── .claude/skills/              # doc-superpowers, document-specialist-skill (git clones); 18 UI/motion skills
                                 #   from emilkowalski/skills (emil-design-eng, animate, choreograph, review-animations ...);
                                 #   react-three-fiber (project skill written from the pmndrs docs); 8 GSAP skills (greensock/gsap-skills);
                                 #   motion-animate (motiondivision/ai-kit); ui-ux-pro-max (local design search, python3 scripts/search.py)
```

## Commands

- `npm run dev` / `npm run build` / `npm run preview` (in `client/`)
- `/doc-superpowers audit` - find docs made stale by code changes
- `/doc-superpowers update` - apply audit fixes
- `/doc-superpowers diagram` - re-render Mermaid diagrams to PNG
- `node docs/tools/build-pdf.mjs` - rebuild the one-PDF documentation (run in the project folder, not in `client/`)
- `node docs/tools/build-guide-pdf.mjs [walkthrough|summary|script|code]` - rebuild the walkthrough (30 pages), summary (20 pages), presentation script (9 pages) and code explained (127 pages) PDFs (same folder; render the walkthrough diagrams first with `doc-tools.sh diagram render docs/guides/app-walkthrough.md`)

## Key Files

| File | Purpose |
|------|---------|
| `client/src/routes/router.jsx` | All routes; add new pages here |
| `client/src/index.css` | Brand tokens and `container-page`, `btn`, `btn-primary`, `btn-outline` |
| `client/src/components/layout/Navbar.jsx` | Site navigation and mobile menu |
| `client/src/components/ui/index.js` | UI kit exports; showcase at `localhost:5173/ui-kit` |
| `client/src/services/authService.js` | Mock login + invite accept shaped like `POST /api/auth/login`, `GET/POST /api/invites/:token`; throws `ApiError` |
| `client/src/services/resourceService.js` | Mock `GET/POST /api/resources`, `DELETE /api/resources/:id`; access rules by role and department |
| `docs/workflows/learning-resources.md` | Learning resources page, session, access rules, planned API, Supabase plan |
| `client/src/services/learningPathService.js` | Mock career quest API: tracks, a user's path, start a path, complete the next course (in order only); onboarding level added to every track |
| `client/src/services/courseLearningService.js` | Mock course learning API: learning state, open and complete an activity (checks reading time, watch time, quiz answers, assignment text), demo reset. Credit only for checked work; no animation gives credit |
| `client/src/services/courseService.js` | Mock `GET /api/courses`, `GET /api/courses/:id`, `GET /api/users/me/dashboard`: catalogue in journey order with `pathStatus`, outline, notices, recent activity, due dates |
| `client/src/components/world/WorldBackdrop.jsx` | The 3D world behind every page; pages pick their island with `useWorldStation(id)` (ids in `worldStations.js`) |
| `client/src/components/pathway/CoursePathway.jsx` | The 3D checkpoint path used by the dashboard, courses, course and career quest pages |
| `client/src/services/activityProgressStore.js` | Saved activity completions in localStorage; first use starts from the enrollment's `completedLessonCount`; each completion updates the enrollment |
| `client/src/services/profileService.js` | Mock `GET /api/users/:id/profile` and `GET /api/users`; who sees which profile; progress numbers |
| `docs/workflows/profile-and-training-progress.md` | Profile and People pages, progress rules, demo data, planned API |
| `docs/adr/ADR-008-learning-resources-links-first-storage-later.md` | Why links first, Supabase Storage later, session moved forward from Step 7 |
| `docs/workflows/authentication.md` | Login and invite flow, roles, validation rules, planned API, demo accounts and invites |
| `docs/adr/ADR-007-company-training-platform-scope.md` | Why SkillForge: invite-only, four roles, compliance reports instead of payments |
| `docs/plans/2026-12-06-phase-1-frontend-plan.md` | The 12 Phase 1 steps and their status |
| `docs/architecture/system-overview.md` | Architecture, tech stack, decisions |
| `docs/conventions.md` | Naming, styling, accessibility, Git rules |
| `docs/SkillForge-Project-Documentation.pdf` | All docs, the prompt log, the source code and this file in one PDF |
| `docs/guides/app-walkthrough.md` | Page-by-page guide: route map, page links, session, data flow, who can do what; builds `docs/SkillForge-App-Walkthrough.pdf` |
| `docs/guides/project-summary.md` | The 20-page summary of all docs; builds `docs/SkillForge-Project-Summary.pdf`. Update it when a step changes the facts it lists |
| `docs/guides/code-explained.md` | Every file of `client/src/` block by block in build order, the routes and the workflows; builds `docs/SkillForge-Code-Explained.pdf`. Update the file's part when you change a file |
| `docs/project-history.md` | Each prompt, what it did, problems and fixes; add an entry after each step |

## Conventions

- Locked stack: React 19, Vite 8, JavaScript (no TypeScript), Tailwind CSS 4 via `@tailwindcss/vite`, React Router 8 (`react-router`), lucide-react; `three` + `@react-three/fiber` only for lazy-loaded 3D scenes (the world backdrop and the pathway); `gsap` + `@gsap/react` for camera flights and the pathway eat timeline; `motion` (Motion for React, `motion/react`, inside `MotionConfig reducedMotion="user"`) for the navbar, page entrances and dialogs; `@fontsource-variable/fredoka` for the display font. Theatre.js is not used. Do not suggest alternatives. Explain any new package before adding it.
- Motion: follow the `emil-design-eng` skill. Use the `ease-out-strong` curve and the `enter`, `card-lift`, `dialog-enter`, `progress-fill` utilities from `index.css`; animate only transform/opacity; no `transition-all`; every animation has a reduced-motion path. No motion on keyboard actions or high-frequency UI (lists, tabs, menus).
- Extend `index.css` only with `@utility`, never `@layer components`. Keep the brand colours.
- Import with `@/...`. PascalCase components, one per file; camelCase functions.
- Build UI from the UI kit (`import { Button } from '@/components/ui'`); no copy-pasted class lists. Links styled as buttons use `buttonClasses()`. Components take `className` last through `cn()`.
- Pages get data only through `src/services/` functions that return Promises (`wait()` latency) and throw `ApiError`; show loading, empty and error states.
- Forms: react-hook-form + `zodResolver(schema)` (schemas in `src/schemas/`), `mode: 'onTouched'`, `noValidate`; map `ApiError.field` to `setError(field)`, else `setError('root.server')` shown in an `Alert`.
- New pages that most users do not open first: `lazy: lazyPage(() => import(...))` in `router.jsx`. Each page sets its own `<title>`.
- Compare roles with `ROLES.*` from `@/constants/roles`, never string literals. No public sign-up pages; new users come from admin invites.
- Server data through TanStack Query (`useQuery`/`useMutation`, keys in `queryKeys` from `@/lib/queryClient`). Logged-in user through `useAuth()`; pages that need a login go inside `RequireAuth`.
- Mock services that need a login call `requireRequestUser()` first; access rules live in the service, responses carry `permissions` flags. Never put a Supabase key in the client: file storage goes through the API (ADR-008).
- Accessible (labels, aria, focus-visible) and responsive from 360px. Grids whose children truncate text need `grid-cols-1` (`minmax(0,1fr)`), or they overflow at 360px.
- Every file in `client/src/` has line-by-line comments; keep them when you change code. Comments must not use bare Tailwind class words (`blur`, `invisible`, `visible`, `shrink`, `ring`): Tailwind scans comments and adds CSS for them.
- Training numbers (status, overdue, progress, certificate status) are made in `profileService`, never in pages. Mock dates use `daysFromNow()`.
- Teaching mode: one Phase 1 step at a time (goal, concepts, files, full code, explanation, backend note, verification, exercise), then stop for "Next".
- The world look: every page calls `useWorldStation(id)`, uses `WorldSignboard` for its h1 and floats `toon-panel` panels over the world (no opaque page backgrounds). Snake and pathway animations only show progress the service already saved; they never mark work complete.
- Every step ends with a docs update; docs use the STE100 voice (document-specialist). Then add a prompt log entry to `docs/project-history.md` and rebuild the PDF.
