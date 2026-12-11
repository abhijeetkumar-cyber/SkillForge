# Management Workspace

The Management Workspace is the work area of the three staff roles: Admin, Manager and Trainer. All three roles use the same layout, the same tables and the same forms. Only the sidebar links and the actions change by role. The workspace has no 3D world and no animation.

Trainees do not use the workspace. They use the forest learning pages (see [Course Ladder](course-ladder.md) and the trainee learning document).

## 1. Layout

| Part | What it does |
|------|--------------|
| Sidebar | From 1024 px: a deep forest green column on the left, the full height of the screen. It has the product name with the role ("Admin workspace") and the links of the role (Section 2). The open page has an emerald background, white text, a gold icon and a thin gold bar on the left |
| Top bar | White, over the page: the person's name and role, **My training** and **Log out**. Below 1024 px it also has the product name and a menu button. The menu button shows the sidebar links in a forest green panel under the top bar |
| Breadcrumbs | Each route with `handle.crumb` adds one level, for example "Workspace › Trainees › Profile › Learning path". The last level is not a link |
| Page | A page header (title, description, actions), then panels and tables from `components/staff/` |

The code:

- `layouts/StaffLayout.jsx`: the frame. It calls `useWorldStation('office')`, so the 3D world does not load.
- `components/staff/StaffSidebar.jsx`: `WORKSPACE_NAV`, the links of each role.
- `components/staff/Breadcrumbs.jsx`: the trail, made with `useMatches()`.
- `components/staff/StaffTabs.jsx`: plain tabs (the arrow keys, Home and End move between tabs).
- `constants/workspace.js`: `wsPath`, all workspace addresses.
- `lib/workspaceKeys.js`: `wsKeys`, the TanStack Query keys. All keys start with `ws`. After a change, a page calls `invalidateQueries({ queryKey: wsKeys.all })`.
- `hooks/useUrlFilters.js`: keeps the filters of a page in the address, so a reload or a shared link shows the same list.

**My training.** Staff also have mandatory courses. **My training** opens their courses (`/courses`) in the learner pages. In the learner sidebar, **Back to workspace** returns to `/workspace`.

### 1.1 Design

The workspace uses the colours of the landing page, on light surfaces, so the whole product looks like one product. It does not use the landing page's 3D forest, serpent, torch cursor or motion.

| Colour | Value | Use |
|--------|-------|-----|
| Deep forest green | `#173D32` (`forest-900`) | The sidebar, page headings, important text, the hover of main buttons |
| Dark forest green | `#102C25` (`forest-950`) | The darkest text |
| Emerald green | `#286B50` (`forest-700`) | Main buttons, the open sidebar link, links, focus outlines, the border and text of second buttons |
| Soft sage | `#DCE8DD` (`forest-100`) | Light green tints (success tags, hover of second buttons) |
| Warm ivory | `#F7F5EC` (`ivory-50`) | The page background, table headings, sidebar text |
| Champagne gold | `#C6A15B` (`gold-500`) | Small accents only: the bar of the open sidebar link, the line of the open tab, the short line under each page header, the mark of each number card, progress bars |
| Soft gold | `#E5D4A8` (`gold-200`) | The icon of the open sidebar link, the product mark |
| White | `#FFFFFF` | Panels, tables, forms, dialogs, the top bar |
| Muted grey | `#777D76` (`muted`) | Placeholders and quiet icons. Small grey text uses a darker grey (`#626862`), so it keeps about 5:1 contrast |
| Light border | `#E6E5DC` (`line`) | Borders and table lines |

How it works: the staff pages and the kit in `components/staff/` use the Tailwind `zinc` (neutral) and `emerald` (accent) scales. The `staff-ui` utility in `index.css` (on the root of `StaffLayout`) maps those two scales to the colours above. So every staff page, table, form and dialog gets the colours from one place, and no page has its own colour classes. Red, amber and sky are not mapped: warnings, errors and destructive actions stay clear. `staffToast` sets the same colours itself, because toasts show outside the staff page.

| Part | Look |
|------|------|
| Main button (`sbtn-primary`) | Emerald with white text; deep forest green on hover |
| Second button (`sbtn-secondary`) | White with a green border and green text; a light sage tint on hover |
| Destructive buttons (`sbtn-danger`, `sbtn-danger-solid`) | Red, as before |
| Panels (`staff-panel`) | White, a light warm border, a very light shadow, 8 px corners |
| Fields (`sfield`) | White, a warm border, an emerald border and outline on focus |
| Text | Inter for all text. Headings in deep forest green |

No motion: hover only changes a colour. No transitions, no entrance animations, no 3D, no parallax, no decoration that moves, and the torch cursor never shows here (only `HomePage` mounts it).

## 2. Navigation by role

| Admin | Manager | Trainer |
|-------|---------|---------|
| Overview | Overview | Overview |
| User management | My trainees | My trainees |
| Trainees | Trainers | My groups |
| Trainers | Courses | My courses |
| Managers | Learning paths | Course builder |
| Courses | Groups | Learning paths |
| Learning paths | Assignments | Assignments |
| Groups | Resources | Reviews |
| Departments | Reports | Resources |
| Invitations | | Reports |
| Reports | | |
| Settings | | |

The routes also check the role (`RequireRole`). The services check the role again, so a hidden link is not the only protection.

## 3. Routes

| Address | Page | Roles |
|---------|------|-------|
| `/workspace` | `WorkspaceOverviewPage`: numbers, quick actions, trainees who need attention, deadlines, recent submissions | All staff |
| `/workspace/users` | `UsersPage`: users table, edit, deactivate, delete | Admin |
| `/workspace/trainees` | `TraineesPage`: trainees with search, filters and sort | All staff |
| `/workspace/trainees/:userId?tab=` | `TraineeProfilePage`: six tabs | All staff (their own trainees) |
| `/workspace/trainees/:userId/path` | `PathEditorPage`: the learning path editor | Admin, the manager, the trainer |
| `/workspace/trainers` | `TrainersPage` | Admin, Manager |
| `/workspace/managers` | `ManagersPage` | Admin |
| `/workspace/courses` | `CoursesPage`: course table (Admin: all courses; Trainer: own courses); the published catalogue for a Manager | All staff |
| `/workspace/courses/new`, `/:courseId`, `/:courseId/edit`, `/:courseId/preview` | The course pages of the course builder ([Course Management](course-management.md)) | Admin, Trainer |
| `/workspace/builder` | `CourseBuilderPage`: drafts and unpublished changes | Admin, Trainer |
| `/workspace/paths` | `PathsPage`: the path of each trainee, and the path templates | All staff |
| `/workspace/groups`, `/:groupId`, `/:groupId/assign` | Groups, one group, the assign wizard | All staff |
| `/workspace/assignments` | `AssignmentsPage`: who got which course, from where | All staff |
| `/workspace/reviews`, `/:submissionId` | Handed-in work and the review form | All staff (only a trainer reviews) |
| `/workspace/resources` | `ResourcesPage`: resources on trainee profiles | All staff |
| `/workspace/departments` | `DepartmentsPage` | Admin |
| `/workspace/invitations` | `InvitationsPage` | Admin |
| `/workspace/reports` | `ReportsPage`: tables and CSV download | All staff |
| `/workspace/settings` | `SettingsPage` | Admin |

**Old addresses.** The router sends the old staff addresses to the workspace. It keeps the query string.

| Old | New |
|-----|-----|
| `/trainer` | `/workspace` |
| `/trainer/courses...` | `/workspace/courses...` |
| `/trainees`, `/team`, `/people` | `/workspace/trainees` |
| `/admin` | `/workspace` |
| `/admin/people` | `/workspace/users` |
| `/admin/invites` | `/workspace/invitations` |
| `/people/:userId` (staff only) | `/workspace/trainees/:userId` |

A trainee who opens a workspace address sees the 403 panel.

## 4. Admin

### 4.1 User management

The table shows the name and email, the role, the department, the status, the joining date and the actions. The filters are search, role, department and status.

| Action | Rule |
|--------|------|
| Edit | Name, job title, employee ID, role, department, manager (required for a trainee), trainer (trainees only) |
| Deactivate | The person cannot log in. The history stays. A manager with a team, a trainer with trainees, your own account and the last admin cannot be deactivated (409) |
| Reactivate | The person can log in again |
| Delete | Only an account with **no history**. The **Delete** button shows only when `permissions.canDelete` is true |

**Delete or deactivate.** History is any course assignment, completed activity, handed-in or reviewed work, certificate, own course, team, trainee, group, trainee resource or sent invite. An account with history answers 409 `HAS_HISTORY`, and the message lists the history. Deactivate that account instead. Delete is for an account made by mistake.

### 4.2 Invitations

- **Invite one person:** name, email, role (Trainee, Trainer or Manager), department, job title, manager (trainees) and trainer (trainees, optional).
- **Invite many:** one person per line ("Name, email"), and the same role, department, job title, manager and trainer for all. Each person is checked alone. The result lists who got an invite and who did not, with the reason (an account exists, a pending invite exists, or the email is in the list twice).
- **Tabs:** Pending, Accepted and Expired, with counts.
- **Copy link:** pending invites only.
- **Resend:** a new link and a new expiry date. The old link stops working. Pending and expired invites only.
- **Cancel:** deletes a pending or expired invite. Its link stops working.

**Phase 1 limit.** SkillForge has no server, so it cannot send email. The admin copies the link and sends it. Phase 2 sends the email.

An accepted invite makes the account with the manager and the trainer of the invite.

### 4.3 Departments and settings

- **Departments:** add, rename and delete. A department that people use cannot be deleted (409).
- **Settings:** the services read these values at the time of each request.

| Setting | Default | Range | What it changes |
|---------|---------|-------|-----------------|
| Invite link days | 7 | 1 to 30 | How long a new or resent invite link works |
| Falling-behind days | 14 | 3 to 60 | Days with no activity before a trainee shows as "Falling behind" |

### 4.4 Overview

Active users (and deactivated), trainees, trainers, managers, courses (and published), active learning paths, pending invites, course completion (and overdue). Each number links to its list.

## 5. Manager

| Task | Where | Rule |
|------|-------|------|
| See the team | My trainees | The trainees whose manager is the viewer |
| Assign or change the trainer | Trainee profile, **Assign trainer** or **Change trainer** | An active trainer, and an optional instruction (500 characters or fewer). The instruction shows on the profile. The courses and the path stay |
| Add a course | Trainee profile, **Add course**; or Courses, **Assign** | Published courses only; a course is never assigned twice. Start date, due date, priority and instructions. The course goes to the end of the path |
| Add a resource | Trainee profile, **Add resource**; or Resources | Section 7 |
| Groups | Groups | Groups of their own trainees |
| Reports | Reports | Their team only |

The manager overview shows trainees, their trainers, active courses, trainees behind schedule, deadlines in 14 days, completed courses and pending assessments.

## 6. Trainer

| Task | Where |
|------|-------|
| See trainees and who needs attention | Overview, My trainees |
| Edit a learning path | Trainee profile, **Edit learning path** ([Learning paths](#8-learning-paths-groups-and-assignments)) |
| Build courses | Course builder, My courses ([Course Management](course-management.md)) |
| Assign a course to one, many or a group | Course page, Assignments, Group assign wizard |
| Review work | Reviews: **Pass** (the marks must reach the pass mark) or **Return for changes** (feedback of 10 characters or more) |

The trainer overview shows trainees, groups, courses, active paths and work to review, with recent submissions and trainees who need attention.

## 7. Trainee profile and resources

The profile (`/workspace/trainees/:userId`) has six tabs. The address keeps the open tab (`?tab=`).

| Tab | Content |
|-----|---------|
| Overview | Numbers, details (email, employee ID, department, manager, trainer, joining date, groups), the current course of the path, the instruction for the trainer |
| Courses | Every assigned course: source ("Mandatory", "Assigned" or "Group: X"), assigned by, start, due, priority, progress, status |
| Learning path | The courses top to bottom with their state: Completed, Current, Open or Locked (and what to finish first) |
| Resources | The resources of this trainee |
| Assessments | **Out of attempts** (only when a quiz or a piece of work has no tries left: **Give one more attempt** adds one try), quiz scores of each course, and each handed-in piece of work with its review |
| Activity | Courses assigned and completed, activities, hand-ins, reviews, resources added and opened |

A staff member's profile (an admin opens a manager) shows the overview only.

**Trainee resources.** Extra material for one trainee, not a course lesson.

| Kind | Fields |
|------|--------|
| PDF file | Stored in IndexedDB (Phase 2: Supabase Storage). 25 MB or less. "Downloadable" off makes it view-only |
| Video link | An `https://` address |
| External link | An `https://` address |

All kinds have a title, a description, a category and instructions. **Edit** can replace the PDF or change the kind. The old file is deleted only after the new one is saved. **Remove** deletes the stored PDF. The trainee sees the resources on their Resources page. The first time they open one, staff see "Opened" with the date.

Who may change resources: the trainee's manager, the trainee's trainer, or an admin.

## 8. Learning paths, groups and assignments

- **Learning path:** one path per trainee (`trainingPaths.v1`). Each entry has a priority, start date, due date, instructions and an unlock rule: after the course above (the default), at once, or after chosen courses. Edits go to a draft. **Publish** makes new assignments, removes assignments of removed courses that were never started, and updates dates. A started course cannot be removed.
- **Templates:** each career track is a template. **Apply template** adds the template courses that are not in the path yet.
- **Groups:** a name, a description and members (trainees the viewer manages). Archive keeps the group and its history.
- **Group assign wizard:** 1 courses, 2 order, dates and instructions, 3 priority and members, 4 review. A member who already has a course keeps their own entry; the result lists them as skipped. A group course shows "Group: X" everywhere.
- **Assignments page:** every assignment in scope, with the source, assigned by, dates, priority, progress and status.

## 9. Reports

Tables only, no charts: trainees, courses, departments and trainers. Filters: department, trainer, course and learner status. **Download CSV** makes the file in the browser from the rows on the page. Nothing is sent anywhere.

## 10. Services

| Service | Functions (Phase 2 route) |
|---------|---------------------------|
| `workspaceService` | `getWorkspaceOverview()` (`GET /api/workspace/overview`), `listCatalogue(filters)` (`GET /api/workspace/catalogue`), `listStaff(role)` (`GET /api/workspace/staff?role=`), `getTraineeWorkspaceInfo(userId)` (`GET /api/workspace/trainees/:userId`) |
| `reportService` | `getReports(filters)` (`GET /api/reports`) |
| `settingsService` | `getSettings()`, `updateSettings(body)` (`GET/PATCH /api/settings`), `currentSettings()` (other services) |
| `inviteService` | `createInvite`, `createInvites` (`POST /api/invites/bulk`), `resendInvite` (`POST /api/invites/:id/resend`), `revokeInvite`, `listInvites` |
| `adminUserService` | `listUsers`, `updateUser`, `setUserStatus`, `deleteUser` (`DELETE /api/admin/users/:id`) |
| `userService` | `assignTrainer(userId, trainerId, instruction)` (managers and admins) |
| `traineeResourceService` | `listTraineeResources`, `addTraineeResource`, `updateTraineeResource` (`PATCH /api/trainee-resources/:id`), `removeTraineeResource`, `markTraineeResourceOpened`, `listManagedTraineeResources` (`GET /api/trainee-resources`) |
| `trainingPathService`, `groupService`, `enrollmentService` | Paths, groups, assignments ([Platform Redesign Plan](../plans/2026-12-09-platform-redesign-plan.md)) |

**Scope rules** (`services/accessRules.js`):

- Admin: every user. Assigns trainers and courses to any active trainee.
- Manager: their team.
- Trainer: their trainees.
- An address for a person outside the viewer's scope answers 404, so the answer does not show who works here.

## 11. Verification

| Test | Checks |
|------|--------|
| `ws-main-ui.mjs` (headless Chrome) | 127: the sidebar of each role, every sidebar page, breadcrumbs, no canvas and no running animation, 403s, old addresses, trainee table, profile tabs, assign trainer, add course, resources (link, PDF, view, edit, remove), catalogue, reports, builder, 360 px |
| `ws-admin-ui.mjs` | 74: users, invites (one, bulk, copy, resend, cancel), delete only without history, departments, settings, trainers, managers, 360 px |
| `ws-paths-ui.mjs` | 87: groups, the wizard with a skip, assignments, the path editor (reorder, add, custom unlock, draft, publish, discard), 360 px |
| `regression.mjs` (since 4.41) | 107: login, routes and pages of every role, the workspace and the trainee pages. Run again after the 4.45 colour change |
| `ws-services-test.mjs` | 41: overview numbers by role, scope 404s and 403s, trainer instruction, resources, settings in use, bulk invite, resend, delete rules, reports |
