# SkillForge: Presentation Script

A script for a presentation of about 12 to 15 minutes, with a live demo. Each part has:

- **Show:** what to put on the screen
- **Say:** the words to speak, in the first person

Before you start:

- Run `npm run dev` in `client/`.
- Open `http://localhost:5173` in the browser.
- Log out, so the demo starts at the home page.
- Keep `client/src/routes/router.jsx` open in the editor.
- All demo accounts use the password `Password123`.

---

> **Update 4.41 (2026-12-09): the Management Workspace.** Admins, managers and trainers now work in one plain workspace at `/workspace` (no 3D world, no animation, a role sidebar and breadcrumbs). The staff pages that this guide names (`/admin`, `/admin/people`, `/admin/invites`, `/team`, `/trainees`, `/trainer/...`) redirect to the workspace. The new pages are in [Management Workspace](../workflows/management-workspace.md). The trainee pages changed too (the top-to-bottom learning path, the course outline, one lesson layout and the final assessment); see the trainee learning document. This guide is not rewritten yet for 4.41.

## Part 1. Introduction (1 minute)

**Show:** the home page.

**Say:**

"Good morning. My project is **SkillForge**. It is a training platform for every role in a company. One place holds all company training: HR policies, full stack development, AI, security, leadership and sales.

There are four roles: **Trainee, Manager, Trainer and Admin**. There is no public sign-up. An admin invites each new person, because this is a company tool and not a public course website. In place of payments, the platform tracks compliance: who completed the mandatory training, and who is overdue.

The project has two phases. **Phase 1**, which I show today, is the complete React frontend. It runs on mock data. **Phase 2** adds a Node.js and Express API with a PostgreSQL database. I designed the mock data in the same shape as the real API responses. When the backend comes, I only change the service functions, and the pages stay the same."

---

## Part 2. Tech stack (1 minute)

**Show:** `client/package.json`, or a slide with the stack.

**Say:**

"I built it with:

- **React 19** for the components
- **Vite 8** as the development server and build tool
- **Tailwind CSS 4** for styling
- **React Router 8** for the pages
- **lucide-react** for the icons

I also used some supporting libraries, each for one job:

- **react-hook-form** and **zod** for forms and validation
- **TanStack Query** to load data and keep it in a cache
- **react-hot-toast** for the small pop-up messages
- **date-fns** for dates
- **clsx** and **tailwind-merge** to combine CSS classes safely

I chose a fixed stack at the start and recorded each important choice in a short decision document, called an ADR. There are nine of them in `docs/adr/`."

---

## Part 3. How the project is organized (1 minute)

**Show:** the `client/src/` folder tree in the editor.

**Say:**

"The code is in `client/src/`, and each folder has one job:

- `pages/` has one file for each page.
- `layouts/` has the frames around the pages: a public frame, the sidebar frame of the app, and the login frame.
- `components/ui/` is my own UI kit: buttons, inputs, cards, badges, alerts, a modal, tabs and progress bars.
- `components/` also has folders for each feature: `auth`, `layout`, `portal`, `resources` and `profile`.
- `services/` is my mock API. Every page gets its data only through these functions.
- `data/` is my mock database: users, invites, departments, resources, courses, enrollments and certificates.

Data moves in four layers. A **page** asks **TanStack Query**. TanStack Query calls a **service function**. The service reads the **mock data**. Each service function waits a little, like a real network request, and returns a Promise. It throws an `ApiError` with an HTTP status code, like a real API."

---

## Part 4. Routing (1.5 minutes)

**Show:** `client/src/routes/router.jsx`.

**Say:**

"All routes are in one file, `router.jsx`. I used React Router's `createBrowserRouter`.

I used **layout routes**. A layout puts a frame around its pages, and the page shows in the place of `<Outlet />`. `PublicLayout` has the navbar and the footer, for the home page and the 404 page. `AuthLayout` is the two-column frame of the login and invite pages. `AppLayout` is the frame of every logged-in page: a sidebar with the links of the person's role.

All logged-in pages are inside a route called **RequireAuth**. It checks the session. If nobody is logged in, it sends the user to `/login` and remembers the page they wanted.

Inside it, a second guard, **RequireRole**, protects the portal: `/admin` pages for the admin, `/team` for a manager and `/trainees` for a trainer. Another role sees a 403 panel, 'You cannot see this page'. This guard only decides what the browser shows. The services check the role again on every request.

Two routes have **URL parameters**: `/invite/:token` and `/people/:userId`. The page reads them with `useParams()`.

Most pages are **lazy**. Their code downloads only when somebody opens them. This made my main JavaScript file smaller. At first it was 519 KB and Vite showed a warning.

Any unknown URL shows my 404 page. If a page crashes, an error page shows in place of a blank screen."

---

## Part 5. Demo: invite and login (2 minutes)

**Show:** go to `http://localhost:5173/invite/welcome-neha`.

**Say:**

"This is how a new employee joins. The admin sends an invite link. The page reads the token from the URL and loads the invite. The name, role, job title and department come from the admin, so the employee cannot change them. The employee only chooses a password."

**Do:** click **Activate account** with the fields empty.

**Say:**

"The form uses react-hook-form with a zod schema. Each field shows its own message, and the focus moves to the first wrong field. The password needs 8 to 72 characters, with a letter and a number. 72 is the limit of bcrypt, which the backend will use to hash passwords."

**Do:** fill in the password two times, tick the box, and submit.

**Say:**

"The account is ready. The app sends me to the login page with my email already filled in. If I open the same invite link again, it says the invite was already used. An expired invite has its own message too."

**Do:** on `/login`, click the **Trainee** demo button, then **Log in**.

**Say:**

"For the demo there is one account for each role. The button only fills the form. After the login I see the toast 'Welcome back, Rahul!'. Each role lands on its own home page: a trainee on the dashboard, a manager on My team, a trainer on My trainees and the admin on the overview. On the left is the sidebar with my links, my name and Log out."

---

## Part 6. How the login session works (1.5 minutes)

**Show:** `client/src/components/auth/AuthProvider.jsx`.

**Say:**

"The session lives in `AuthProvider`. It wraps the whole app, so every page can read the logged-in user with my own hook, `useAuth()`.

Inside, I used **useState** to keep the session: the status (checking, logged in or logged out) and the user. I used **useEffect** to run one check when the app starts. If a token is stored in the browser, the effect asks the service who owns that token. A page reload then does not log you out. The effect also has a cleanup with an `ignore` flag, so a late answer cannot overwrite newer data.

At login and at logout I clear the TanStack Query cache. The next person on the same computer then never sees the data of the person before."

**Do:** reload the page. You are still logged in.

---

## Part 7. Demo: learning resources (2 minutes)

**Show:** `/resources` as the trainee.

**Say:**

"This is the learning resources page. It has 39 real links that I checked: freeCodeCamp on YouTube, Udemy, Coursera, MDN, GeeksforGeeks and more. They cover every department.

Not everybody sees everything. Rahul is in Engineering, so he sees 32 links: the links for everyone and the links for Engineering. The admin sees all 39. The **service** applies this rule, not the page. Each resource comes back with a permission flag, `canRemove`. The page only reads that flag to decide whether to show the bin icon."

**Do:** type in the search box, choose a topic, then click **Clear filters**.

**Say:**

"The filters are in **useState** in the page. The page gives them to the `ResourceFilters` component as **props**, together with an `onChange` callback. When I type, the child calls the callback, and the parent updates its state."

**Do:** click **Add document**, add an `https://` link, and submit.

**Say:**

"Every role can add a document link. The same zod schema checks the form in the browser and again in the service, because a server must never trust the browser. A duplicate link is refused. After the add, the new card shows at once, because I put it straight into the TanStack Query cache, and then the list loads again in the background.

The 'Upload a video' option is visible but disabled. It switches on when I connect Supabase Storage in Phase 2. The storage key will stay on the server and never in the frontend."

**Do:** click the bin icon on your new card, then **Remove**.

**Say:**

"Here props and state work together. The page keeps `resourceToRemove` in state. Each `ResourceCard` gets an `onRemove` prop. The click sets the state, and the page passes the resource as a prop to `RemoveResourceModal`. Inside my `Modal` component, a **useEffect** opens the browser's native dialog and stops the page behind it from scrolling."

---

## Part 8. Demo: profiles and the portal (2 minutes)

**Show:** click **My profile** in the sidebar to open `/profile`.

**Say:**

"Each person has a profile with all their training progress: the job details, a warning for an overdue mandatory course, the progress bars and the tabs **To do**, **Completed** and **Certificates**. All these numbers come from `profileService`, not from the page. The profile and the portal lists therefore always show the same values."

**Do:** log out, then log in as **Manager**. On **My team**, choose **Asha Verma** as Karan's trainer.

**Say:**

"Vikram lands on **My team**. Each trainee card shows progress and an overdue badge. Only a manager picks the trainer, and the choice saves at once. The service sends a permission flag for each card, so the page shows the select only where the rules allow it."

**Do:** log in as **Trainer**. On **My trainees**, click **Assign course** on Karan's card, pick a course, and submit.

**Say:**

"Karan is now on Asha's list. The dialog disables the courses he already has, with the reason. A past due date is refused. After the assign, TanStack Query refreshes every list that starts with the `users` key."

**Do:** log in as **Admin**. Show **Overview**, then **People** with a filter, then **Invites**.

**Say:**

"The admin sees the company numbers, every user with filters, and the invites. An invite link can be copied or revoked. A trainee who types `/admin` sees the 403 panel, and a trainee who opens another person's profile gets 'Profile not found'. The API gives the same answer for a person who does not exist and for a person you may not see."

---

## Part 9. UI kit, accessibility and phones (1 minute)

**Show:** narrow the browser to phone width, or show `/ui-kit`.

**Say:**

"I did not repeat class lists on every page. I built a **UI kit** of 16 components and use it everywhere. Each component takes props for its variant and size, and a `className` prop to adjust it. The `/ui-kit` page shows all of them, only in development.

I also built in accessibility:

- every field has a label
- errors are read by screen readers
- every control shows a visible keyboard focus
- the tabs work with the arrow keys
- the modal and the phone drawer keep the focus inside, and Escape closes them

Every page works from a 360-pixel phone screen. On a phone the sidebar becomes a drawer. While it is open, the page behind it is inert, the focus moves into it, and Escape closes it and returns the focus to the menu button. That is another **useEffect**: it sets this up only while the drawer is open, and its cleanup removes it again."

---

## Part 10. Testing, documentation and problems I solved (1.5 minutes)

**Show:** `docs/` and the PDFs.

**Say:**

"I checked each step with a production build and automated browser tests in headless Chrome:

- 15 checks for the UI kit
- 21 for login and invites
- 34 for learning resources
- 42 for the profiles
- 102 for the roles data and services
- 81 for the portal, at desktop width and at 360 pixels

All of them pass.

I documented the project as I built it. There is an architecture overview, a document for each feature, nine decision records, a full project history, and three PDFs: the full documentation, a 30-page walkthrough of each page, and a 20-page summary. Each line of the source code also has a comment that explains it.

Some problems I solved:

- npm packages installed in the wrong folder gave 'Missing script: dev'. I learned to always run npm in the folder that has `package.json`.
- The pages scrolled sideways on a phone, because a long email made a grid column too wide. I fixed it with `grid-cols-1`.
- Some YouTube links that I added from memory pointed to the wrong videos. I checked every video ID with YouTube's oEmbed service."

---

## Part 11. What comes next and closing (1 minute)

**Show:** the plan, `docs/plans/2026-12-06-phase-1-frontend-plan.md`.

**Say:**

"Phase 1 has 12 steps. The shell, the UI kit, the login, the resources, the profiles, the course pages and the portal for the four roles are done. Next I will build:

- the trainee side of the assignments
- animation and interface quality across the portal
- the trainer's course builder with drag and drop
- compliance reports and charts for the admin

After that, Phase 2 replaces the mock services with the real Express API and the PostgreSQL database.

To sum up: SkillForge is a training platform with invite-only accounts, four roles with their own home pages, login and role guards, role-based access rules in the services, a reusable UI kit, and training progress for each person. It is built so that the backend can connect without a change to the pages. Thank you. I am happy to take your questions."

---

## Questions You May Get

| Question | Short answer |
|----------|--------------|
| Why mock data and not a real backend? | So I could build and test the full interface first. The mock services have the same inputs, outputs and errors as the planned API, so Phase 2 changes only the service functions |
| Why TanStack Query and not useEffect for data? | It gives loading and error states, caching and reloading with no extra code. I use useEffect only for side effects such as listeners and the start-up session check |
| Where are props used? | In almost every component. Data props like `person` and `resource`, option props like `variant` and `size`, callbacks like `onRemove` and `onChange`, and `children` in `Card`, `Alert` and `AuthProvider` |
| Where is useState used? | For values that the user changes: the phone drawer in AppSidebar, the filters and dialogs on ResourcesPage and AdminPeoplePage, the password toggle, and the login session in AuthProvider |
| Where is useEffect used? | For side effects only: the session check in AuthProvider, the invite load in AcceptInvitePage, the Escape key in Navbar, the drawer in AppSidebar, the search delay in AdminPeoplePage, and two in Modal (open the dialog, stop the page scroll) |
| Is hiding a button enough for security? | No. The services check the access rules for each request, and the Express API will do the same in Phase 2. The page only reads the permission flags |
| How do you stop one user seeing another user's data? | The service checks the session and the rules. A forbidden profile gets 404. The query cache is cleared at login and logout |
| Why invite-only? | It is a company tool. HR or L&D decide who joins and with which role and department |
| How did you make it responsive? | Mobile-first Tailwind classes, a sidebar that becomes a drawer below 1024 pixels, one-column grids, and tests at 360 pixels |
| How is the code organized? | Pages, layouts, a UI kit, feature components, services, schemas and mock data, with the `@` import alias |
