# SkillForge Backend

The Express API for SkillForge: Node.js 22+, Express 5, MongoDB Atlas (Mongoose), Brevo, Backblaze B2 (file storage).
Plan and decisions: [`docs/plans/2026-12-11-backend-audit-and-plan.md`](../docs/plans/2026-12-11-backend-audit-and-plan.md), [ADR-010](../docs/adr/ADR-010-backend-stack-mongodb-r2-brevo.md), [ADR-011](../docs/adr/ADR-011-invite-only-single-company-same-origin-api.md), [ADR-012](../docs/adr/ADR-012-backblaze-b2-replaces-cloudflare-r2.md).

**Status:** Phase 0 done (2026-12-12): Express app, MongoDB connection, security middleware, `GET /api/health`, Jest tests, Postman collection.
Phase 1 done (2026-12-12): the 13 Mongoose models and their indexes, password hashing, `create-admin` and `seed`.
Phase 2 done (2026-12-12): login, logout, sessions (httpOnly cookie), password change / forgot / reset, invitations (create, bulk, resend, revoke, open, accept in a transaction), emails (Brevo or the console), rate limits, audit log rows.
Phase 3 backend done (2026-12-12): admin users (edit, deactivate, reactivate + email, delete rules), departments, teams, roles, settings, access rules (`services/access.service.js`), trainer assignment + history, groups, the staff lists, the audit log reader. The React app stays on mock data until Phase 9.
Phase 4 backend done (2026-12-13): the course builder: courses, drafts, modules, lessons and assessments, materials (links and notes; file materials and thumbnails wait for the Phase 5 uploads), publish in one transaction, discard, status, duplicate, delete.
Phase 5 backend done (2026-12-13): file uploads to private storage (signed links; Backblaze B2 since 2026-12-14, first Cloudflare R2; the server checks the size and the first bytes), file materials, videos and course pictures, the shared resource library (links), and the resources for one trainee (PDF, video link, link).
Phase 6 backend done (2026-12-13): course assignments (one trainee, several trainees, a group), the assignment lists, learning paths (order, lock, draft and publish, templates), the learner catalogue and course page, the workspace catalogue and trainee extras, and the "new courses" and trainer emails.
Phase 7 backend done (2026-12-13): course learning (open and complete each activity with server checks, video heartbeats, quizzes graded on the server, tries and one more attempt), hand-ins and reviews (admins may review, D8), course completion with its certificate, the profile, the trainee dashboard and the "submission reviewed" email.
Phase 9 done (2026-12-13): every React service calls this API (the mock data and mock helpers are deleted); a video link to watch lasts 4 hours. Phase 10 prepared (2026-12-13): `render.yaml` in the project folder, the Pages Function `client/functions/api/[[path]].js` and the steps in [the deployment guide](../docs/guides/deployment-guide.md). Nothing is deployed yet: the keys come from the learner ([inputs needed](../docs/plans/inputs-needed.md)).

Phase 8 backend done (2026-12-13): supervision (the Trainees page, the activity history, the trainer overview), the workspace overview, the reports, notifications (each training email also makes one; no bell in the interface yet, D7), and the daily jobs (due-soon and overdue reminders, clean-up of unfinished uploads and old invitations).

Full details: the [API reference](../docs/guides/backend-api-reference.md) (every endpoint) and the [backend architecture](../docs/architecture/backend-architecture.md).

## Endpoints so far

| Method and path | Who | What |
|---|---|---|
| GET `/api/health` | anyone | API and database status |
| POST `/api/auth/login` | anyone | sets the session cookie, returns `{ user }` |
| POST `/api/auth/logout` | anyone | deletes the session |
| GET `/api/auth/me` | logged in | the current user |
| POST `/api/auth/password/change` | logged in | needs the current password; ends the other sessions |
| POST `/api/auth/password/forgot` | anyone | emails a reset link (always 202) |
| POST `/api/auth/password/reset` | anyone with a link | new password; ends every session |
| GET `/api/invites`, GET `/api/invites/options` | admin, manager | the list, and the choices of the invite form |
| POST `/api/invites`, POST `/api/invites/bulk` | admin, manager | invite one, or up to 50 |
| POST `/api/invites/:id/resend`, DELETE `/api/invites/:id` | admin, manager (own invites) | new link, revoke |
| GET `/api/invites/:token`, POST `/api/invites/:token/accept` | anyone with the link | open the invite, create the account |
| GET `/api/admin/users?search&role&departmentId&status` | admin | every user with team size, trainee count, `canDelete` |
| PATCH `/api/admin/users/:id` | admin | edit details, role, department, manager, trainer (keeps the trainer history) |
| POST `/api/admin/users/:id/status` | admin | `{ status: 'deactivated' }` ends every session; `'active'` sends the "account reactivated" email |
| DELETE `/api/admin/users/:id` | admin | only without history (else 409 `HAS_HISTORY`: deactivate instead) |
| GET `/api/users?role=trainer` / `?role=manager` | manager + admin / admin | the pickers of the forms |
| PATCH `/api/users/:userId/trainer` | the trainee's manager, admin | choose the trainer, with an optional note |
| GET `/api/users/:userId/trainer-history` | staff who can see the trainee | every past trainer, newest first |
| GET `/api/departments` | logged in | `[{ id, name }]` |
| GET/POST `/api/admin/departments`, PATCH/DELETE `/api/admin/departments/:id` | admin | departments with numbers; delete only when unused |
| GET `/api/admin/teams`, GET `/api/admin/roles` | admin | managers and their people; the four roles |
| GET/PATCH `/api/settings` | admin | invite link days, falling-behind days |
| GET/POST `/api/groups`, GET/PATCH `/api/groups/:id`, POST `/api/groups/:id/archive` and `/restore` | staff (own groups; admin all) | groups of trainees the viewer manages |
| GET `/api/workspace/staff?role=trainer\|manager` | admin, manager (trainers only) | the Trainers and Managers pages |
| GET `/api/admin/audit-logs?action&actorId&targetType&targetId&cursor&limit` | admin | who changed what, newest first, in pages |
| GET/POST `/api/manage/courses`, GET/PATCH/DELETE `/api/manage/courses/:courseId` | trainer (own courses), admin (all) | the course list (filters, summary); the builder course (`?version=draft\|live`); create; edit the details (in the draft); delete a draft course that nobody has |
| POST `/api/manage/courses/:courseId/publish`, `/duplicate`, `/status`; DELETE `/api/manage/courses/:courseId/draft` | trainer (own), admin | publish (one transaction), copy, archive / restore / back to draft, discard the changes |
| POST `/api/manage/courses/:courseId/modules`; PATCH/DELETE `…/modules/:moduleId`; POST `…/modules/:moduleId/move`, `/duplicate`, `/activities` | trainer (own), admin | modules, and new lessons and assessments in a module |
| PATCH/DELETE `/api/manage/courses/:courseId/activities/:activityId`; POST `…/move`, `…/module`, `…/materials`; PATCH/DELETE `…/materials/:materialId`; POST `…/materials/:materialId/move` | trainer (own), admin | edit, move and delete lessons, assessments and their materials |
| PUT `/api/manage/courses/:courseId/thumbnail` | trainer (own), admin | `{ fileId }` sets the course picture in the draft; `{ fileId: null }` removes it |
| POST `/api/files/uploads` | logged in (100 per 15 minutes) | `{ kind, name, size, mimeType }` → a `pending` file and a signed upload link (10 minutes) |
| POST `/api/files/uploads/:fileId/complete` | the uploader | checks the real size and the first bytes: `ready`, or the file is deleted (415) |
| GET `/api/files/:fileId/url?download=true` | who may see the file | a signed link (5 minutes) to open or save the file |
| DELETE `/api/files/:fileId` | the uploader, admin | only while nothing uses the file (409 `FILE_IN_USE`) |
| GET `/api/storage/status` | logged in | `{ connected, provider }` (`b2` or `memory`) |
| GET/POST `/api/resources`, DELETE `/api/resources/:id` | logged in (remove: who added it, admin) | the shared library: links for everyone or for some departments |
| GET/POST `/api/users/:userId/resources` | who may see the trainee (add: the trainee's manager or trainer, admin) | the resources for one trainee |
| GET `/api/trainee-resources?search&traineeId&kind` | staff | the resources of every trainee the viewer manages |
| PATCH/DELETE `/api/trainee-resources/:id`; POST `…/:id/open` | the trainee's manager or trainer, admin; open: the trainee | edit, remove, mark as opened (the first time only) |
| GET `/api/users/:userId/assignable-courses`, POST `/api/users/:userId/enrollments` | the trainee's manager or trainer, admin | the "Add Course" search; assign one course (dates, priority, note) |
| GET `/api/assignable-trainees`, POST `/api/enrollments/bulk` | staff | the trainee picker; one course to up to 200 trainees (each assigned or skipped with the reason) |
| POST `/api/groups/:id/assignments` | the group's owner, admin | courses in order for chosen members ("From group") |
| GET `/api/courses/:courseId/assignments`, GET `/api/assignments?search&courseId&groupId&status` | staff | who has a course; every assignment the viewer may see |
| GET `/api/users/me/learning-path` | logged in | the trainee's own path, top to bottom, with completed / current / open / locked |
| GET `/api/users/:userId/learning-path`, PUT `…/draft`, POST `…/publish`, DELETE `…/draft` | the trainee's manager or trainer, admin | the path editor: save a draft, publish it (assigns new courses, drops unstarted removed ones) |
| GET `/api/learning-paths?search`, GET `/api/path-templates` | staff | the paths of my trainees; the 17 career-track templates |
| GET `/api/courses`, GET `/api/courses/:courseId` | logged in | the learner catalogue; the course page (403 `COURSE_LOCKED` for a locked course on the trainee's path) |
| GET `/api/workspace/catalogue?search&categoryId`, GET `/api/workspace/trainees/:userId` | staff | the published courses with assignment numbers; a trainee's path, groups, trainer note and permissions |
| GET `/api/courses/:courseId/learning` | the trainee who has the course | the lesson page state: chapters, each activity completed / current / locked, progress, XP, stage, badges |
| POST `/api/activities/:activityId/open` | the trainee (120 writes per minute) | opens the current activity and starts the server's clock; quiz questions come without the answers |
| POST `/api/activities/:activityId/video-opened`, POST `…/progress` | the trainee | a video link was started; a heartbeat of an uploaded video (every 5 s, `{ paused }`; the server adds 10 s at most per beat) |
| POST `/api/activities/:activityId/complete` | the trainee | the body is the evidence (`reachedEnd`, `answers`, `text`, `link`, `fileId`); the server checks it, grades quizzes, saves hand-ins |
| POST `/api/courses/:courseId/progress/reset` | the trainee | demo reset of one course; development only (404 in production) |
| GET `/api/submissions?status&courseId&traineeId`, GET `/api/submissions/:id` | staff (list); the trainee, reviewers, staff who see the trainee (one) | the review queue and the review page |
| POST `/api/submissions/:id/review` | the course trainer, the trainee's trainer, admin (D8) | pass or return with marks and feedback; emails the trainee |
| GET `/api/users/me/submissions`, GET `/api/users/me/learning-home` | logged in (dashboard: trainees) | my hand-ins; the trainee dashboard |
| GET `/api/users/:userId/profile` | the user, staff who see them | numbers, enrollments, certificates, permissions |
| GET `/api/users/:userId/locked-assessments`, POST `/api/users/:userId/assessments/:activityId/attempts` | staff who see the trainee (grant: who may assign, or the course trainer) | assessments with no tries left; one more attempt with a note |
| GET `/api/supervision?departmentId&trainerId&courseId&status&search` | staff | the Trainees page: one row per trainee in scope (progress, falling behind, current course), deadlines, filter menus |
| GET `/api/users/:userId/activity` | the user, staff who see them | the activity history, newest first |
| GET `/api/trainer/overview` | trainers | the trainer's courses, trainees, work to review, trainees falling behind |
| GET `/api/workspace/overview` | staff | the overview of the role (admin, manager or trainer numbers) |
| GET `/api/reports?departmentId&trainerId&courseId&status` | staff | the report tables (totals, trainees, courses, departments, trainers) |
| GET `/api/notifications?status&cursor&limit`, GET `…/unread-count`, POST `…/:id/read`, POST `…/read-all` | logged in (own only) | my notifications |
| POST `/api/admin/jobs/run` | admin | runs the daily jobs now |

Somebody else's record answers **404** (the same as "does not exist"), so changing an id in the address never shows another person's data. A route the role may not use answers **403**.

The course builder writes every change to the course's draft (`CourseDraft`); trainees read only the live `Course`, `Module` and `Activity` rows. Publish copies the draft to the live rows in one transaction and keeps their ids, so trainee progress stays attached. When two people save the same draft at the same moment, the second save answers 409 `DRAFT_CHANGED`. The builder shows quiz answers; every other activity query hides them.

Files: the browser never sends a file through the API. It asks the API for a signed upload link, sends the bytes straight to the storage with a PUT, and then calls "complete". The link only accepts the content type and the exact size that the API signed. On "complete" the API reads the real size and the first bytes (a `.exe` renamed to `.pdf` is refused and deleted). The storage key (`files/<id>.<ending>`) is made by the server and never leaves it. A file opens only through a short signed link, for the people that the file's owner (a course, a trainee resource) allows. A file that nothing uses any more is deleted from the storage.

Storage: `STORAGE_PROVIDER=b2` (Backblaze B2: free up to 10 GB, no payment card) needs `B2_ENDPOINT` (for example `https://s3.us-east-005.backblazeb2.com`; the region is read from it), `B2_KEY_ID`, `B2_APPLICATION_KEY` and `B2_BUCKET` (section 6 of `.env.example`). Empty `STORAGE_PROVIDER` means `b2` when all four are set. The bucket also needs a CORS rule: run `npm run storage-cors` once (it allows `APP_ORIGIN`), and `npm run storage-cors -- https://<project>.pages.dev` after the Pages site exists. Links last `STORAGE_UPLOAD_URL_SECONDS` (600) and `STORAGE_DOWNLOAD_URL_SECONDS` (300); a video to watch gets at least 4 hours. Without the B2 values, development uses `memory`: the files stay in the API's memory, behind signed `/api/dev-storage/...` links, and are lost on restart. Production refuses to start with `memory`.

Assignments and paths: a course is never assigned twice (a unique index on trainee + course) and only a published course can be assigned. Each new assignment also goes to the end of the trainee's learning path, in the same transaction. The path decides the order: a course opens when the course before it is completed (or at once, or after chosen courses); a locked course answers 403 `COURSE_LOCKED`. Dates arrive as "YYYY-MM-DD": a start date is the start of that day and a due date the end of that day in `APP_TIMEZONE` (Asia/Kolkata). After the commit each trainee gets one email that lists every new course of the request; when a staff member chooses a new trainer, the trainer and the trainee each get an email.

Learning: the server decides what counts, never the browser. "Open" starts a clock on the server; a lesson completes after 8 seconds of reading (the demo value), the end of the page and a started video link. An uploaded video completes when the heartbeats add up to 90% of its length. A quiz is graded on the server against answers the browser never gets; each graded try counts, and staff can give one more attempt. Handed-in work counts for the order at once, but the course completes (with its certificate) only after a reviewer passes all of it. Two requests at the same moment never give credit twice (conditional updates and unique indexes; the loser gets 409).

Daily jobs: inside the API every hour (`JOBS_ENABLED`, on by default except in tests). Each open course of an active trainee gets one "due soon" reminder (due within 7 days) and one "overdue" reminder, from 09:00 in `APP_TIMEZONE`; nothing is sent twice. Uploads left unfinished for 24 hours are deleted, and so are revoked or expired invitations 30 days later. `npm run jobs` runs them once (for a Render Cron Job); an admin can run them with `POST /api/admin/jobs/run`.

Emails: with `EMAIL_PROVIDER=log` (development) each email, with its link, is printed in the terminal where `npm run dev` runs. With `brevo`, set `BREVO_API_KEY` and a verified `EMAIL_FROM_ADDRESS`.

## Commands (run them in `backend/`)

| Command | What it does |
|---------|--------------|
| `npm install` | Installs the packages (first time, and after `package.json` changes) |
| `npm run dev` | Starts the API on http://localhost:4000 with your `.env`; restarts when a file changes |
| `npm start` | Starts the API without the file watcher (Render uses this) |
| `npm test` | Runs all Jest tests against an in-memory MongoDB (never touches Atlas) |
| `npm run create-admin` | Creates an admin account in the database of your `.env` (asks for the details and a hidden password). The only way to make the first user |
| `npm run jobs` | Runs the daily jobs once (reminders and clean-up) against the database of your `.env`, prints the summary and exits |
| `npm run storage-cors` | Puts the CORS rule on the B2 bucket with the keys of your `.env` (the B2 website cannot write it for the S3 API). It allows `APP_ORIGIN` and the addresses after `--` (for example `npm run storage-cors -- https://<project>.pages.dev`), methods PUT, GET and HEAD, header `content-type`. It prints the saved rule, never a key |
| `npm run set-password -- --email <address>` | A new random password for one account, printed once (for an admin who cannot log in). `-- --demo`: new passwords for the ten demo accounts. Ends their sessions |
| `npm run seed` | Development only: adds the frontend's 10 demo users (password in `docs/demo-accounts.md`) and 5 departments to an empty database. `npm run seed -- --add` adds them next to the people already there (next free employee ids, same-name departments reused; nothing deleted). `npm run seed -- --reset` deletes the people data first (with their course assignments and learning paths). Refuses when `NODE_ENV=production` |

Run the React app at the same time (`cd client && npm run dev`): the browser calls http://localhost:5173/api/..., and Vite passes it to port 4000.

Postman: import `../postman/SkillForge.postman_collection.json` and `../postman/SkillForge.local.postman_environment.json`, choose the environment "SkillForge – Local", start `npm run dev`, and send the requests in **Health & Security**. Each folder says the phase it tests and the order to run it in; the **Files** and **Resources** folders also send test bytes to the signed upload link. Folders that use ids saved by another folder say so (Managers after Users, Activities after Courses); **Assignments** makes and removes its own two courses. Run **Learning**, then **Reviews**: they make one course, learn it, review it and remove it; one Learning request waits 9 seconds (the reading time). Run **Supervision & Reports**, then **Notifications**: they make one course, read the supervision, overview and report numbers, run the daily jobs as an admin, and remove the course.

## Environment variables

1. `.env.example` is the template, with a comment for every variable. It is committed.
2. `.env` is your copy with the real values. Git ignores it. Paste your keys there, never in `.env.example` and never in a chat or an issue.
3. Each section of the file says the phase that first needs it. Empty values are fine until then.

## How a request moves through the folders

```
request → routes/ → middleware/ → controllers/ → services/ → models/ → MongoDB
                    (security,    (read the      (business   (Mongoose
                     login,        request,       rules,      schemas)
                     role,         send the       permission
                     validation)   response)      checks)
```

## Folders

| Folder | What goes in it |
|--------|-----------------|
| `src/config/` | Reads and checks `.env` (`env.js`), connects to MongoDB (`db.js`), cookie settings (`cookies.js`). `env.js` also checks the B2 storage values |
| `src/routes/` | The URL table: which path and method calls which controller, with which middleware. One file per area (auth, invites, users, courses ...) |
| `src/middleware/` | Code that runs before a controller: proxy check, origin check (CSRF), login check, role check, input validation, rate limits, the 404 and error handlers |
| `src/controllers/` | Reads the request, calls a service, sends the response. No business rules here |
| `src/services/` | The business rules and permission checks (`access.service.js`: who may see whom). Never touches `req` or `res`, so tests can call it directly |
| `src/services/storage/` | `index.js` picks the file storage: `b2.provider.js` (Backblaze B2 through the S3 API, signed links) or `memory.provider.js` (development and tests). `file.service.js` holds the upload rules and the "who may open this file" checks |
| `src/services/email/` | `email.service.js` (Brevo, or the console in development) and `templates/` (invitation, account created, password reset, account reactivated ...) |
| `src/models/` | Mongoose schemas: fields, rules and indexes of each MongoDB collection. `index.js` exports every model and `syncAllIndexes()`; `enums.js` holds the value lists; `plugins/toJSON.js` shapes the JSON (`id`, hidden fields) |
| `src/validators/` | The backend's own zod schemas for request bodies, query strings and route parameters (ADR-011 §5) |
| `src/utils/` | Small helpers: `ApiError`, logger, password hashing, tokens, file-type check, dates |
| `src/jobs/` | The daily jobs (Phase 8): reminders, clean-up, the hourly scheduler |
| `scripts/` | `create-admin.js` (the first admin), `seed-dev.js` (demo data, development only), `run-jobs.js` (the daily jobs once) and `setup-storage-cors.js` (the B2 bucket CORS rule) |
| `tests/` | Jest + Supertest tests against an in-memory MongoDB; `helpers/` makes test users and logs in as a role |

`../postman/` (in the project root) holds the Postman collection and environment.

The `.gitkeep` files only make Git keep the empty folders. Delete each one when its folder gets its first real file.
