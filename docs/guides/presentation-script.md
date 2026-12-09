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

## Part 1. Introduction (1 minute)

**Show:** the home page.

**Say:**

"Good morning. My project is **SkillForge**. It is a training platform for every role in a company. One place holds all company training: HR policies, full stack development, AI, security, leadership and sales.

There are four roles: **Employee, Manager, Trainer and Admin**. There is no public sign-up. An admin invites each employee, because this is a company tool and not a public course website. In place of payments, the platform tracks compliance: who completed the mandatory training, and who is overdue.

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
- `layouts/` has the frames around the pages.
- `components/ui/` is my own UI kit: buttons, inputs, cards, badges, alerts, a modal, tabs and progress bars.
- `components/` also has folders for each feature: `auth`, `layout`, `resources` and `profile`.
- `services/` is my mock API. Every page gets its data only through these functions.
- `data/` is my mock database: users, invites, departments, resources, courses, enrollments and certificates.

Data moves in four layers. A **page** asks **TanStack Query**. TanStack Query calls a **service function**. The service reads the **mock data**. Each service function waits a little, like a real network request, and returns a Promise. It throws an `ApiError` with an HTTP status code, like a real API."

---

## Part 4. Routing (1.5 minutes)

**Show:** `client/src/routes/router.jsx`.

**Say:**

"All routes are in one file, `router.jsx`. I used React Router's `createBrowserRouter`.

I used **layout routes**. `PublicLayout` puts the navbar and the footer around most pages, and the page shows in the place of `<Outlet />`. `AuthLayout` is the two-column frame of the login and invite pages.

The pages that need a login are inside a route called **RequireAuth**: `/resources`, `/profile`, `/people` and `/people/:userId`. RequireAuth checks the session. If nobody is logged in, it sends the user to `/login` and remembers the page they wanted. After the login, the user goes back to that page.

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

**Do:** on `/login`, click the **Employee** demo button, then **Log in**.

**Say:**

"For the demo there is one account for each role. The button only fills the form. After the login I see the toast 'Welcome back, Rahul!', and the navbar changes: it now shows my links, my name and Log out."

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

**Show:** `/resources` as the employee.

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

## Part 8. Demo: profiles and training progress (2 minutes)

**Show:** click your avatar in the navbar to open `/profile`.

**Say:**

"Each person has a profile with all their training progress. At the top are the job details. Then there is a warning: one mandatory course is overdue. Below it are the overall progress, the mandatory progress, the learning time and four numbers. The tabs **To do**, **Completed** and **Certificates** list each course with its lessons, due date and quiz score.

All these numbers come from `profileService`, not from the page. The profile, the People page and later the reports therefore always show the same values. The mock dates are counted from today, so the demo always has overdue, due-soon and expiring items."

**Do:** log out, then log in as **Manager**. Click **My team**, then click **Karan Malhotra**.

**Say:**

"A manager gets a **My team** link. Vikram sees his four team members, each with an 'On track' or 'overdue' badge and two progress bars. Karan has two overdue mandatory courses. Each card is built with the `PersonCard` component, which gets one person as a prop."

**Do:** log in as **Admin** and open **People**.

**Say:**

"The admin sees everybody: eight people. An employee who types the URL of someone else's profile gets 'Profile not found'. The API gives the same answer for a person who does not exist and for a person you may not see, so it does not tell you who works in the company."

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
- the modal keeps the focus inside, and Escape closes it

Every page works from a 360-pixel phone screen. On a phone the navbar becomes a menu, and the Escape key closes it. That is another **useEffect**: it adds a key listener only while the menu is open, and removes it again."

---

## Part 10. Testing, documentation and problems I solved (1.5 minutes)

**Show:** `docs/` and the PDFs.

**Say:**

"I checked each step with a production build and automated browser tests in headless Chrome:

- 15 checks for the UI kit
- 21 for login and invites
- 34 for learning resources
- 42 for the profiles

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

"Phase 1 has 12 steps. Steps 0 to 3 are done, plus learning resources and profiles. Next I will build:

- the full mock data layer, with modules, lessons and quizzes
- the training library and the course pages
- a dashboard for each role
- the course player, quizzes and certificates
- the trainer's course builder with drag and drop
- the manager and admin pages with charts and compliance reports

After that, Phase 2 replaces the mock services with the real Express API and the PostgreSQL database.

To sum up: SkillForge is a training platform with invite-only accounts, four roles, protected routes, a login session, role-based access rules, a reusable UI kit, and training progress for each person. It is built so that the backend can connect without a change to the pages. Thank you. I am happy to take your questions."

---

## Questions You May Get

| Question | Short answer |
|----------|--------------|
| Why mock data and not a real backend? | So I could build and test the full interface first. The mock services have the same inputs, outputs and errors as the planned API, so Phase 2 changes only the service functions |
| Why TanStack Query and not useEffect for data? | It gives loading and error states, caching and reloading with no extra code. I use useEffect only for side effects such as listeners and the start-up session check |
| Where are props used? | In almost every component. Data props like `person` and `resource`, option props like `variant` and `size`, callbacks like `onRemove` and `onChange`, and `children` in `Card`, `Alert` and `AuthProvider` |
| Where is useState used? | For values that the user changes: the menu in the Navbar, the filters and dialogs on ResourcesPage, the password toggle, and the login session in AuthProvider |
| Where is useEffect used? | Five places: the session check in AuthProvider, the invite load in AcceptInvitePage, the Escape key in Navbar, and two in Modal (open the dialog, stop the page scroll) |
| Is hiding a button enough for security? | No. The services check the access rules for each request, and the Express API will do the same in Phase 2. The page only reads the permission flags |
| How do you stop one user seeing another user's data? | The service checks the session and the rules. A forbidden profile gets 404. The query cache is cleared at login and logout |
| Why invite-only? | It is a company tool. HR or L&D decide who joins and with which role and department |
| How did you make it responsive? | Mobile-first Tailwind classes, a phone menu, one-column grids, and tests at 360 pixels |
| How is the code organized? | Pages, layouts, a UI kit, feature components, services, schemas and mock data, with the `@` import alias |
