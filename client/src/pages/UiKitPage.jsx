// useState keeps a value that, when changed, makes React render the component again.
import { useState } from 'react';
// Link changes the URL without a full page reload.
import { Link } from 'react-router';
// Icons from lucide-react, used in the examples below.
import {
  Apple,
  ArrowRight,
  Award,
  BookOpen,
  CircleCheck,
  Clock,
  Flame,
  Mail,
  MessageSquare,
  Palette,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  Users,
} from 'lucide-react';
// Every UI kit component, from one index file (src/components/ui/index.js).
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  ProgressBar,
  Select,
  Spinner,
  Tabs,
  Textarea,
  buttonClasses,
} from '@/components/ui';
// The world UI pieces: the wooden page signboard and the stat sticker.
import WorldSignboard from '@/components/world/WorldSignboard';
import StatSticker from '@/components/world/StatSticker';
// Flies the 3D world camera to an island; this page uses the home island.
import useWorldStation from '@/hooks/useWorldStation';

// Example options for the Category select box. value is saved, label is shown.
const CATEGORY_OPTIONS = [
  { value: 'web', label: 'Web Development' },
  { value: 'data', label: 'Data Science' },
  { value: 'design', label: 'UI/UX Design' },
];

// Every style (variant) of Button and Badge, so the page can show them all with map().
const BUTTON_VARIANTS = ['primary', 'secondary', 'outline', 'ghost', 'danger'];
const BADGE_VARIANTS = ['neutral', 'brand', 'success', 'warning', 'danger', 'info'];

// One StatSticker per tone, so the page shows every badge colour. Each item has made-up example numbers.
const STICKER_EXAMPLES = [
  { tone: 'sun', icon: Flame, value: 3, label: 'In progress', hint: '2 not started' },
  { tone: 'grass', icon: Apple, value: '7/12', label: 'Courses completed', hint: '58% of your training' },
  { tone: 'sky', icon: Clock, value: '14h', label: 'Learning time', hint: '420 XP from checked work' },
  { tone: 'berry', icon: Award, value: 4, label: 'Valid certificates', hint: '1 expires soon' },
  { tone: 'wood', icon: BookOpen, value: 39, label: 'Resources', hint: 'Checked links' },
  { tone: 'danger', icon: TriangleAlert, value: 2, label: 'Overdue', hint: 'Finish these first' },
];

/**
 * Development-only page that shows every UI kit component.
 * The router adds /ui-kit only when import.meta.env.DEV is true.
 */
export default function UiKitPage() {
  // Fly the world camera to the home island while this page is open.
  useWorldStation('home');
  // true while the fake "Save changes" button shows its loading state.
  const [isSaving, setIsSaving] = useState(false);
  // The value of the example progress bar, from 0 to 100. It starts at 40.
  const [progress, setProgress] = useState(40);
  // true while the example modal is open.
  const [isModalOpen, setIsModalOpen] = useState(false);
  // The id of the chosen tab in the Tabs example.
  const [activeTab, setActiveTab] = useState('overview');

  // Pretend to save: show the loading state, then stop it after 1.5 seconds.
  function handleFakeSave() {
    setIsSaving(true);
    // setTimeout runs the function once after 1500 milliseconds.
    setTimeout(() => setIsSaving(false), 1500);
  }

  // The tabs for the Tabs example. Each tab has an id, a label and the content to show.
  // icon and count are optional. disabled: true makes a tab that cannot be chosen.
  const tabs = [
    {
      id: 'overview',
      label: 'Overview',
      icon: BookOpen,
      content: <p className="text-sm text-slate-600">What you will learn in this course.</p>,
    },
    {
      id: 'curriculum',
      label: 'Curriculum',
      count: 12,
      content: <p className="text-sm text-slate-600">12 lessons in 3 modules.</p>,
    },
    {
      id: 'reviews',
      label: 'Reviews',
      icon: MessageSquare,
      content: <p className="text-sm text-slate-600">4.8 out of 5 from 230 learners.</p>,
    },
    { id: 'faq', label: 'FAQ', disabled: true, content: null },
  ];

  // world-page (index.css) keeps the page transparent over the 3D world.
  // container-page (from index.css) centers the content and adds side padding.
  return (
    <div className="world-page container-page pt-8">
      {/* React 19 moves this <title> into the page <head> (the browser tab text). */}
      <title>UI kit | SkillForge</title>

      {/* The page header is a WorldSignboard, so it is also the signboard example: */}
      {/* icon, eyebrow, title (the page h1), description, actions and children are all filled in. */}
      <WorldSignboard
        icon={Palette}
        eyebrow="Development only"
        title="UI kit"
        description="Every shared component in one place. Check each one with the mouse, the keyboard (Tab, Enter, Escape, arrow keys) and at a width of 360 pixels."
        actions={
          <Link to="/" className={buttonClasses({ variant: 'outline' })}>
            Back home
          </Link>
        }
      >
        {/* children: anything under the text, like a badge row or a progress bar. */}
        <div className="flex flex-wrap gap-2">
          <Badge variant="warning" dot>
            Development only
          </Badge>
          <span className="toon-tag">Station: home</span>
        </div>
      </WorldSignboard>

      {/* All example cards, one under the other. */}
      <div className="mt-6 grid grid-cols-1 gap-6">
        {/* Buttons. Each example group is a toon-panel <section> floating over the world. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="buttons-heading">
          <h2 id="buttons-heading" className="text-xl font-bold">
            Button
          </h2>
          {/* One button per variant. The label is the variant name with a capital first letter. */}
          <div className="mt-4 flex flex-wrap gap-3">
            {BUTTON_VARIANTS.map((variant) => (
              <Button key={variant} variant={variant}>
                {variant[0].toUpperCase() + variant.slice(1)}
              </Button>
            ))}
          </div>
          {/* Sizes, icons and states. */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {/* The three sizes. Medium is the default, so it needs no size prop. */}
            <Button size="sm">Small</Button>
            <Button>Medium</Button>
            <Button size="lg">Large</Button>
            {/* An icon before the text (leftIcon) and after the text (rightIcon). */}
            <Button leftIcon={Plus}>Add lesson</Button>
            <Button variant="outline" rightIcon={ArrowRight}>
              Continue
            </Button>
            {/* An icon-only button. It has no text, so aria-label gives it a name for screen readers. */}
            <Button size="icon" variant="ghost" leftIcon={Trash2} aria-label="Delete lesson" />
            {/* A disabled button cannot be clicked. */}
            <Button disabled>Disabled</Button>
            {/* A loading button: while isSaving is true it shows a spinner and the text "Saving". */}
            <Button isLoading={isSaving} loadingText="Saving" onClick={handleFakeSave}>
              Save changes
            </Button>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            {/* A Link with button styles. buttonClasses() returns the same classes that Button uses. */}
            <Link to="/" className={buttonClasses({ variant: 'secondary' })}>
              Link styled as a button
            </Link>
            {/* fullWidth fills the row on phones. sm:w-auto makes it normal width from 640px. */}
            <Button fullWidth variant="outline" className="sm:w-auto">
              Full width on mobile
            </Button>
          </div>
        </section>

        {/* Form fields. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="fields-heading">
          <h2 id="fields-heading" className="text-xl font-bold">
            Input, Textarea, Select
          </h2>
          {/* One column on small screens, two columns from 768px (md). */}
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {/* A required text field. autoComplete="name" lets the browser fill in the name. */}
            <Input label="Full name" placeholder="Asha Verma" autoComplete="name" required />
            {/* An email field with an icon and a hint text under it. */}
            <Input
              label="Email"
              type="email"
              leftIcon={Mail}
              placeholder="you@example.com"
              hint="We never share your email."
              autoComplete="email"
            />
            {/* A field in its error state. defaultValue sets the first value without React state. */}
            <Input
              label="Password"
              type="password"
              defaultValue="123"
              error="Password must be at least 8 characters."
              autoComplete="new-password"
            />
            {/* A search field with a search icon. */}
            <Input label="Search courses" type="search" leftIcon={Search} placeholder="React, Python, design" />
            {/* A select box built from an options array. The placeholder shows until you choose. */}
            <Select label="Category" placeholder="Choose a category" defaultValue="" options={CATEGORY_OPTIONS} />
            {/* A disabled select box. Here the options are written as <option> children. */}
            <Select label="Level" defaultValue="beginner" disabled hint="Locked after publishing.">
              <option value="beginner">Beginner</option>
            </Select>
            {/* A multi-line text field. md:col-span-2 makes it use both columns. */}
            <Textarea
              className="md:col-span-2"
              label="Course description"
              placeholder="What will learners be able to do after this course?"
              hint="Two or three sentences."
            />
          </div>
        </section>

        {/* Two cards side by side from 1024px. */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Badges and avatars. */}
          <section className="toon-panel p-5 sm:p-6" aria-labelledby="badges-heading">
            <h2 id="badges-heading" className="text-xl font-bold">
              Badge and Avatar
            </h2>
            {/* One badge per variant, each with a dot, then a larger badge with an icon. */}
            <div className="mt-4 flex flex-wrap gap-2">
              {BADGE_VARIANTS.map((variant) => (
                <Badge key={variant} variant={variant} dot>
                  {variant}
                </Badge>
              ))}
              <Badge variant="success" size="md" icon={CircleCheck}>
                Published
              </Badge>
            </div>
            {/* Avatars in five sizes. Without src, an avatar shows the initials of the name. */}
            {/* The broken image falls back to initials. The last one shows a real picture. */}
            <div className="mt-6 flex flex-wrap items-end gap-3">
              <Avatar name="Asha Verma" size="xs" />
              <Avatar name="Ravi Kumar" size="sm" />
              <Avatar name="Meera" size="md" />
              <Avatar name="Broken Image" src="/does-not-exist.png" size="lg" />
              <Avatar name="SkillForge Logo" src="/favicon.svg" size="xl" />
            </div>
            {/* An avatar next to the name. decorative hides it from screen readers, */}
            {/* so the name is not read twice. */}
            <div className="mt-6 flex items-center gap-3">
              <Avatar name="Asha Verma" decorative />
              <div>
                <p className="text-sm font-semibold text-slate-900">Asha Verma</p>
                <p className="text-xs text-slate-500">Trainer, Web Development</p>
              </div>
            </div>
          </section>

          {/* Progress bars and spinners. */}
          <section className="toon-panel p-5 sm:p-6" aria-labelledby="progress-heading">
            <h2 id="progress-heading" className="text-xl font-bold">
              ProgressBar and Spinner
            </h2>
            <div className="mt-4 grid gap-5">
              {/* A bar that uses the progress state. showValue shows the percent. */}
              <ProgressBar label="Course progress" value={progress} showValue />
              {/* A small, full, green bar. */}
              <ProgressBar value={100} variant="success" size="sm" />
              {/* Buttons that change progress by 10. setProgress((p) => ...) gets the */}
              {/* previous value p. Math.max and Math.min keep it between 0 and 100. */}
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setProgress((p) => Math.max(p - 10, 0))}>
                  -10%
                </Button>
                <Button size="sm" variant="outline" onClick={() => setProgress((p) => Math.min(p + 10, 100))}>
                  +10%
                </Button>
              </div>
              {/* Spinners in three sizes. The label is read by screen readers. */}
              <div className="flex items-center gap-6">
                <Spinner size="sm" />
                <Spinner />
                <Spinner size="lg" label="Loading courses" />
              </div>
            </div>
          </section>
        </div>

        {/* Two more cards side by side from 1024px. */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Tabs. */}
          <section className="toon-panel p-5 sm:p-6" aria-labelledby="tabs-heading">
            <h2 id="tabs-heading" className="text-xl font-bold">
              Tabs
            </h2>
            {/* "Controlled" tabs: this page keeps the chosen tab in activeTab (value), */}
            {/* and Tabs calls onChange with the new id when the user picks a tab. */}
            <Tabs className="mt-4" label="Course sections" tabs={tabs} value={activeTab} onChange={setActiveTab} />
            {/* Shows the current activeTab value, so you can see the state change. */}
            <p className="mt-4 text-xs text-slate-500">
              Selected tab: <code>{activeTab}</code>
            </p>
          </section>

          {/* Modal. */}
          <section className="toon-panel p-5 sm:p-6" aria-labelledby="modal-heading">
            <h2 id="modal-heading" className="text-xl font-bold">
              Modal
            </h2>
            <p className="mt-2 text-sm text-slate-600">Opens a native dialog. Escape or the backdrop closes it.</p>
            {/* The button that opens the modal. */}
            <Button className="mt-4" variant="danger" leftIcon={Trash2} onClick={() => setIsModalOpen(true)}>
              Delete course
            </Button>
            {/* The modal. open shows or hides it; onClose closes it. */}
            {/* footer is JSX for the bottom row: two buttons that both close the modal. */}
            <Modal
              open={isModalOpen}
              onClose={() => setIsModalOpen(false)}
              title="Delete this course?"
              description="Learners who are enrolled lose access to it."
              footer={
                <>
                  <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="danger" onClick={() => setIsModalOpen(false)}>
                    Delete course
                  </Button>
                </>
              }
            >
              {/* The children are the body text of the modal. */}
              <p className="text-sm text-slate-600">
                You cannot undo this. The course, its 12 lessons and its quizzes will be removed.
              </p>
            </Modal>
          </section>
        </div>

        {/* Empty state. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="empty-heading">
          <h2 id="empty-heading" className="text-xl font-bold">
            EmptyState
          </h2>
          {/* An icon, a title, a description and an action button for an empty list. */}
          <EmptyState
            className="mt-4"
            icon={Users}
            title="No learners yet"
            description="When learners enrol in your course, they appear here."
            action={<Button leftIcon={Plus}>Invite learners</Button>}
          />
        </section>

        {/* World signboard. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="signboard-heading">
          <h2 id="signboard-heading" className="text-xl font-bold">
            WorldSignboard
          </h2>
          {/* The signboard draws the page h1, so a page has only one. The header of this page is the example. */}
          <p className="mt-2 text-sm text-slate-600">
            The page header at the top of this page. Every page uses one for its title, so it renders the page
            heading (h1): use only one per page.
          </p>
          {/* The props, as small sticker tags. */}
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="WorldSignboard props">
            {/* One tag per prop name. */}
            {['eyebrow', 'title', 'description', 'icon', 'actions', 'children', 'className'].map((prop) => (
              <li key={prop} className="toon-tag">
                {prop}
              </li>
            ))}
          </ul>
        </section>

        {/* Stat stickers. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="stickers-heading">
          <h2 id="stickers-heading" className="text-xl font-bold">
            StatSticker
          </h2>
          <p className="mt-2 text-sm text-slate-600">One per tone: sun, grass, sky, berry, wood and danger.</p>
          {/* grid-cols-1 at 360px: the labels truncate, so the column must be able to narrow. */}
          <ul className="mt-4 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
            {/* One sticker per example. tone is pulled out for the key; the rest (icon, value, label, hint) is spread in. */}
            {STICKER_EXAMPLES.map(({ tone, ...sticker }) => (
              <li key={tone}>
                <StatSticker tone={tone} {...sticker} />
              </li>
            ))}
          </ul>
        </section>

        {/* Surfaces. */}
        <section className="toon-panel p-5 sm:p-6" aria-labelledby="surfaces-heading">
          <h2 id="surfaces-heading" className="text-xl font-bold">
            Surfaces: card, toon-panel, toon-sign, toon-tag
          </h2>
          {/* 1 column on phones, 2 from 768px. */}
          <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* The Card component (the card utility): paper, a 2px ink outline and a 4px base. */}
            <Card>
              <p className="font-display text-lg font-bold text-ink">Card / card</p>
              <p className="mt-1 text-sm text-slate-600">For grouped content inside a panel.</p>
            </Card>
            {/* card + card-lift: the card rises 2px on mouse hover (none with less motion). */}
            <Card interactive>
              <p className="font-display text-lg font-bold text-ink">Card interactive</p>
              <p className="mt-1 text-sm text-slate-600">Adds card-lift, for cards that are links.</p>
            </Card>
            {/* toon-panel: thicker lines and a deeper base, for the main sections of a page. */}
            <div className="toon-panel bg-sand-100 p-5">
              <p className="font-display text-lg font-bold text-ink">toon-panel</p>
              <p className="mt-1 text-sm text-slate-600">A big world panel. Add your own padding.</p>
            </div>
            {/* toon-sign: dark wood with paper text, for titles and calls to action. */}
            <div className="toon-sign p-5">
              <p className="font-display text-lg font-bold">toon-sign</p>
              <p className="mt-1 text-sm text-sand-100">Paper text on wood, about 6:1 contrast.</p>
            </div>
          </div>
          {/* toon-tag: small sticker labels. */}
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="toon-tag">toon-tag</span>
            <span className="toon-tag bg-grass-300">Done</span>
            <span className="toon-tag bg-sun-300">Next up</span>
            <span className="toon-tag bg-sky-200">3 of 8</span>
          </div>
        </section>
      </div>
    </div>
  );
}
