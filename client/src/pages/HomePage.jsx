// Link changes the URL without a full page reload.
import { Link } from 'react-router';
// Icons from lucide-react. Each icon is a React component that draws an SVG.
import {
  BookOpen,
  BrainCircuit,
  BriefcaseBusiness,
  CalendarClock,
  ChartColumn,
  CodeXml,
  Compass,
  GraduationCap,
  Handshake,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogIn,
  MailCheck,
  Presentation,
  Route,
  Scale,
  ShieldCheck,
  Users,
} from 'lucide-react';
// buttonClasses gives a Link the look of a UI kit button.
import { buttonClasses } from '@/components/ui';
// The wooden signboard that holds the page title (the h1) in the 3D world.
import WorldSignboard from '@/components/world/WorldSignboard';
// Flies the 3D world camera to this page's island.
import useWorldStation from '@/hooks/useWorldStation';
// The login session: user is null when nobody is logged in.
import { useAuth } from '@/hooks/useAuth';
// The role ids and their display names.
import { ROLES, ROLE_LABELS } from '@/constants/roles';
// cn joins CSS class names.
import { cn } from '@/lib/cn';

// The three numbers on the hero signboard. The data lives in arrays, so the JSX
// can make the same markup for each item with map().
const STATS = [
  { value: '250+', label: 'Trainings' },
  { value: '40+', label: 'Job roles' },
  { value: '98%', label: 'Policy completion' },
];

// The six training topic cards. Each item has an icon component, a title and a description.
const TOPICS = [
  { icon: Scale, title: 'HR and company policies', description: 'Code of conduct, leave, POSH, data privacy.' },
  { icon: CodeXml, title: 'Software engineering', description: 'Full stack, cloud, testing and code review.' },
  { icon: BrainCircuit, title: 'AI and data', description: 'AI tools at work, prompt writing, analytics.' },
  { icon: ShieldCheck, title: 'Security and compliance', description: 'Phishing, passwords, incident reporting.' },
  { icon: Handshake, title: 'Leadership and management', description: 'Feedback, one-to-ones, hiring, coaching.' },
  { icon: BriefcaseBusiness, title: 'Sales and customer skills', description: 'Product knowledge, demos, support.' },
];

// The four steps of "How it works", drawn as numbered checkpoints on a sand path.
// They are the four product features, in the order a company uses them.
const FEATURES = [
  {
    icon: Route,
    title: 'A path for each role',
    description: 'Each job role gets its own learning path, from the first day to expert level.',
  },
  {
    icon: CalendarClock,
    title: 'Mandatory training with due dates',
    description: 'Assign policy training to a department or role, with reminders before the due date.',
  },
  {
    icon: ListChecks,
    title: 'Quizzes and policy sign-off',
    description: 'Employees pass a quiz or confirm that they read a policy, and the record is kept.',
  },
  {
    icon: ChartColumn,
    title: 'Reports for managers and HR',
    description: 'See completion by team, department and role, and who is overdue, at a glance.',
  },
];

// The four roles, shown as little stickers. Labels come from ROLE_LABELS, so they match the rest of the app.
// tone is the colour of the icon badge; tilt turns each sticker a little, like a sticker put on by hand.
const ROLE_STICKERS = [
  { id: ROLES.EMPLOYEE, icon: GraduationCap, text: 'Learns on their own path', tone: 'bg-grass-300', tilt: '-rotate-2' },
  { id: ROLES.MANAGER, icon: Users, text: 'Follows the training of their team', tone: 'bg-sky-200', tilt: 'rotate-1' },
  { id: ROLES.TRAINER, icon: Presentation, text: 'Builds and teaches courses', tone: 'bg-sun-300', tilt: '-rotate-1' },
  { id: ROLES.ADMIN, icon: KeyRound, text: 'Invites people and keeps everyone compliant', tone: 'bg-pink-200', tilt: 'rotate-2' },
];

/**
 * A section heading: a small sticker label over the h2 and an optional line of text.
 * id names the h2, so the section can point to it with aria-labelledby.
 */
function SectionHeading({ id, tag, title, description, className }) {
  return (
    <div className={cn('max-w-2xl', className)}>
      {/* The sticker label over the heading. */}
      <p className="toon-tag inline-block">{tag}</p>
      {/* The section heading. Headings already use the display font and ink colour (index.css). */}
      <h2 id={id} className="mt-3 text-3xl font-bold text-balance sm:text-4xl">
        {title}
      </h2>
      {/* The optional text under the heading. */}
      {description && <p className="mt-3 text-base leading-7 text-pretty text-slate-600 sm:text-lg">{description}</p>}
    </div>
  );
}

/** "/": the public landing page. It shows inside PublicLayout (Navbar + Footer), over the 3D world. */
export default function HomePage() {
  // Fly the world camera to the home island, where the snake mascot lives.
  useWorldStation('home');
  // The logged-in user, or null. It picks which buttons the hero shows.
  const { user } = useAuth();

  // world-page (index.css) keeps the page transparent, so the 3D world shows around the panels.
  return (
    <div className="world-page">
      {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
      {/* It is the same text as index.html, so the tab does not change on the landing page. */}
      <title>SkillForge | Training for every role in your company</title>

      {/* Hero */}
      {/* aria-label names the section for screen readers (the h1 inside the signboard has no id to point to). */}
      <section className="container-page" aria-label="Welcome to SkillForge">
        {/* Two columns from 1024px. Only the left column has content: on wide screens the camera */}
        {/* puts the home island in the right half, so that half stays open to show it. */}
        {/* min-h centres the hero in most of the first screen on wide screens. */}
        <div className="grid grid-cols-1 items-center gap-8 py-10 sm:py-14 lg:min-h-[78svh] lg:grid-cols-2">
          {/* Left column: the signboard and the pinned course note. */}
          {/* Entrance (choreograph skill, seen once per visit): the signboard leads and rises the */}
          {/* furthest (16px); the note follows 100ms later. Nothing waits before it can be clicked. */}
          <div className="flex min-w-0 flex-col gap-6">
            <div style={{ '--enter-y': '16px' }} className="enter">
              <WorldSignboard
                icon={ShieldCheck}
                eyebrow="For every team in your company"
                title="Training for every role, in one place"
                description="HR policies, full stack engineering, AI, security, leadership and more. Give each role the right training, track who finished it, and prove compliance."
              >
                {/* The buttons sit under the text (children), not on the right side of the board: */}
                {/* the board is only half the screen wide, so a row next to the title would crowd it. */}
                <div className="flex flex-wrap gap-3">
                  {user ? (
                    <>
                      {/* Logged in: go straight to the training. */}
                      <Link to="/dashboard" className={buttonClasses({ variant: 'primary', size: 'lg' })}>
                        <LayoutDashboard className="size-5" aria-hidden="true" /> Go to dashboard
                      </Link>
                      <Link to="/courses" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
                        <BookOpen className="size-5" aria-hidden="true" /> Browse courses
                      </Link>
                    </>
                  ) : (
                    <>
                      {/* Logged out: log in, or scroll down to the tour of the product. */}
                      <Link to="/login" className={buttonClasses({ variant: 'primary', size: 'lg' })}>
                        <LogIn className="size-5" aria-hidden="true" /> Log in
                      </Link>
                      <a href="#tour" className={buttonClasses({ variant: 'outline', size: 'lg' })}>
                        <Compass className="size-5" aria-hidden="true" /> Take the tour
                      </a>
                    </>
                  )}
                </div>
                {/* The numbers. <dl> is a description list: <dt> is the label, <dd> is the value. */}
                {/* A dashed line on the board splits them from the text above. */}
                <dl className="mt-5 grid grid-cols-3 gap-3 border-t-2 border-dashed border-wood-500 pt-4">
                  {/* map() makes one block for each item in STATS. key must be unique in the list. */}
                  {STATS.map((stat) => (
                    <div key={stat.label} className="flex min-w-0 flex-col">
                      {/* sand-100 on the dark wood has about 6:1 contrast, so small text stays readable. */}
                      <dt className="text-xs font-medium text-sand-100 sm:text-sm">{stat.label}</dt>
                      {/* order-first shows the value above the label, but screen readers still read the label first. */}
                      <dd className="order-first font-display text-2xl font-bold text-paper sm:text-3xl">{stat.value}</dd>
                    </div>
                  ))}
                </dl>
                {/* Two small facts about access: invite-only accounts and compliance reports. */}
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="How access works">
                  <li className="toon-tag inline-flex items-center gap-1.5">
                    <MailCheck className="size-3.5" aria-hidden="true" /> Invite-only accounts
                  </li>
                  <li className="toon-tag inline-flex items-center gap-1.5">
                    <ChartColumn className="size-3.5" aria-hidden="true" /> Compliance reports
                  </li>
                </ul>
              </WorldSignboard>
            </div>

            {/* Decorative course note */}
            {/* A paper note pinned under the sign: a picture of a course card in the product. */}
            {/* aria-hidden hides all of it from screen readers, because it is only a picture. */}
            {/* It enters 100ms after the signboard; the tilt is a fixed transform, not motion. */}
            <div
              style={{ '--delay': '100ms', '--enter-y': '16px' }}
              className="enter w-full max-w-sm self-center sm:self-start"
              aria-hidden="true"
            >
              <div className="toon-panel relative -rotate-1 p-4">
                {/* The red pin at the top of the note. float-bob moves it slowly (none with less motion). */}
                <span className="float-bob absolute -top-2.5 left-1/2 size-5 -translate-x-1/2 rounded-full border-[3px] border-ink bg-berry-500" />
                {/* The course banner: a grass block with ink text. */}
                <div className="rounded-2xl border-2 border-ink bg-grass-300 p-4 text-ink">
                  <ShieldCheck className="size-8" />
                  <p className="mt-3 text-xs font-semibold">Mandatory · Due 15 December</p>
                  <p className="font-display text-lg font-bold">Information security basics</p>
                </div>
                {/* The progress label and the percent value, at the two ends of one row. */}
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">Your progress</span>
                  <span className="font-display font-semibold text-ink">68%</span>
                </div>
                {/* A simple progress bar: a sand track with a sun bar at 68%. */}
                {/* progress-fill (index.css) fills it from 0 once. The 450ms delay starts the fill */}
                {/* as the note lands, so the two read as one motion. */}
                <div className="mt-2 h-3 overflow-hidden rounded-full border-2 border-ink bg-sand-100">
                  <div style={{ '--progress-offset': '-32%', transitionDelay: '450ms' }} className="progress-fill h-full bg-sun-400" />
                </div>
                {/* A small line about who assigned the course. */}
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-sand-100 p-2.5">
                  <CalendarClock className="size-5 shrink-0 text-ink" />
                  <p className="text-sm text-slate-700">Assigned to all employees by People and Culture</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Training topics */}
      {/* id="tour": the "Take the tour" button scrolls here. scroll-mt keeps the heading clear of the navbar. */}
      <section id="tour" className="container-page mt-4 scroll-mt-24" aria-labelledby="topics-heading">
        {/* One big floating paper panel for the section. */}
        <div className="toon-panel p-5 sm:p-8">
          <SectionHeading
            id="topics-heading"
            tag="The training library"
            title="Training for everything your teams need"
            description="One library for policies, technical skills and people skills, built by your own experts."
          />

          {/* A grid of topic cards: 1 column on phones, 2 from 640px, 3 from 1024px. */}
          <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* One card per topic. "icon: Icon" renames the field, because a component name */}
            {/* in JSX must start with a capital letter. */}
            {TOPICS.map(({ icon: Icon, title, description }) => (
              <li key={title} className="card flex items-start gap-4 p-4 sm:p-5">
                {/* The icon in a small sun badge with an ink outline. */}
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border-2 border-ink bg-sun-300 text-ink">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                {/* The topic title and description. min-w-0 lets long words wrap at 360px. */}
                <div className="min-w-0">
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* How it works */}
      <section className="container-page mt-10" aria-labelledby="features-heading">
        {/* A sand-coloured panel, like a beach the path runs over. */}
        <div className="toon-panel bg-sand-100 p-5 sm:p-8">
          <SectionHeading
            id="features-heading"
            tag="How it works"
            title="Built for how companies train"
            description="Employees learn, managers follow their team, trainers build courses, and admins keep everyone compliant."
          />

          {/* The checkpoints: an ordered list, because the steps come one after another. */}
          {/* One column on phones (the path runs down), four columns from 1024px (the path runs across). */}
          <ol className="relative mt-8 grid grid-cols-1 gap-6 lg:grid-cols-4">
            {/* The dashed sand path behind the checkpoint numbers. Decoration only. */}
            {/* Down the left side on phones and tablets ... */}
            <span className="absolute top-2 bottom-2 left-[1.3rem] border-l-4 border-dashed border-sand-500 lg:hidden" aria-hidden="true" />
            {/* ... and across the top from 1024px. */}
            <span className="absolute top-[1.3rem] right-6 left-6 hidden border-t-4 border-dashed border-sand-500 lg:block" aria-hidden="true" />

            {/* One checkpoint per feature. index + 1 is the step number. */}
            {FEATURES.map(({ icon: Icon, title, description }, index) => (
              <li key={title} className="relative flex min-w-0 gap-4 lg:flex-col">
                {/* The numbered checkpoint: a round sun stone with an ink outline, over the path. */}
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full border-[3px] border-ink bg-sun-400 font-display text-lg font-bold text-ink shadow-[0_3px_0_0_var(--color-ink)]">
                  {/* The shown number is decoration; the ordered list already tells screen readers the step. */}
                  <span aria-hidden="true">{index + 1}</span>
                </span>
                {/* The signpost card for the step. */}
                <div className="card min-w-0 flex-1 p-4 sm:p-5">
                  {/* The step icon in a small grass badge. */}
                  <span className="grid size-10 place-items-center rounded-xl border-2 border-ink bg-grass-300 text-ink">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{description}</p>
                </div>
              </li>
            ))}
          </ol>

          {/* The four roles */}
          <h3 className="mt-10 text-xl font-bold">Four roles, one world</h3>
          {/* The role stickers: 1 column at 360px, 2 from 480px, 4 from 1024px. */}
          <ul className="mt-4 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
            {/* One sticker per role. The tilt is a fixed transform; there is no motion here. */}
            {ROLE_STICKERS.map(({ id, icon: Icon, text, tone, tilt }) => (
              <li key={id} className={cn('card flex items-center gap-3 p-3', tilt)}>
                {/* The role icon in a coloured badge. */}
                <span className={cn('grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink text-ink', tone)}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {/* The role name and what that role does. */}
                <div className="min-w-0">
                  <p className="font-display text-lg leading-tight font-bold text-ink">{ROLE_LABELS[id]}</p>
                  <p className="text-sm text-slate-600">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Call to action */}
      {/* The last section: a wooden sign that asks the visitor to log in (or go to the dashboard). */}
      <section className="container-page mt-10" aria-labelledby="cta-heading">
        <div className="toon-sign px-6 py-10 text-center sm:px-12">
          {/* text-paper overrides the ink colour that headings get from index.css. */}
          <h2 id="cta-heading" className="text-2xl font-bold text-paper sm:text-3xl">
            Turn your experts into trainers
          </h2>
          {/* sand-100 on the dark wood has about 6:1 contrast. */}
          <p className="mx-auto mt-3 max-w-xl text-sand-100">
            Subject experts build courses with the step-by-step course builder. Admins review each course before
            employees see it.
          </p>
          {/* The sun button on the wood. A logged-in user goes to the dashboard instead of the login page. */}
          <Link to={user ? '/dashboard' : '/login'} className={buttonClasses({ variant: 'primary', size: 'lg', className: 'mt-8' })}>
            {user ? 'Go to your dashboard' : 'Log in to start'}
          </Link>
        </div>
      </section>
    </div>
  );
}
