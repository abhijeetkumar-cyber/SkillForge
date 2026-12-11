// Link opens a page of the app.
import { Link } from 'react-router';
// motion reveals each block once when it scrolls into view.
import { motion } from 'motion/react';
// The arrows of the links.
import { ArrowRight, ArrowUpRight } from 'lucide-react';
// The places of the journey and their links.
import { CHAPTERS, chapterLink } from '@/components/forest/forestStory';
// The role home pages and labels.
import { homePathOf } from '@/constants/portal';
import { ROLES, ROLE_LABELS } from '@/constants/roles';

// The strong ease-out curve of the app (index.css --ease-out-strong).
const EASE_OUT = [0.23, 1, 0.32, 1];
// The reveal of a block: it fades in and rises 18px, once. "Reduce motion" keeps only the fade.
const REVEAL = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.8, ease: EASE_OUT },
};

// The four roles. Labels come from ROLE_LABELS, so they match the rest of the app.
const ROLE_ROWS = [
  { id: ROLES.EMPLOYEE, text: 'Follows a personal learning path, one course at a time, with real checks.' },
  { id: ROLES.TRAINER, text: 'Builds and publishes courses, reviews hand-ins and follows their trainees.' },
  { id: ROLES.MANAGER, text: 'Follows the team, assigns courses and trainers, and sees who falls behind.' },
  { id: ROLES.ADMIN, text: 'Invites people, manages accounts and departments, and sets the rules.' },
];

// The training topics of the course library.
const TOPICS = [
  ['HR and company policies', 'Code of conduct, leave, POSH, data privacy'],
  ['Software engineering', 'Full stack, cloud, testing and code review'],
  ['AI and data', 'AI tools at work, prompt writing, analytics'],
  ['Security and compliance', 'Phishing, passwords, incident reporting'],
  ['Leadership and management', 'Feedback, one-to-ones, hiring, coaching'],
  ['Sales and customer skills', 'Product knowledge, demos, support'],
];

/**
 * The plain part under the forest: the four roles, the training topics, a direct link to each
 * capability and a last call to enter. It is the target of "Skip to the overview" and of the
 * navbar's "Roles" link, so a visitor can see the whole platform without the journey.
 */
export default function PlatformOverview({ user }) {
  return (
    <section id="overview" aria-labelledby="overview-title" className="lux relative scroll-mt-24 bg-pine-950 px-5 pt-24 pb-28 sm:px-8">
      <div className="mx-auto max-w-7xl">
        {/* The roles. */}
        <motion.div {...REVEAL} className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="lux-eyebrow">Roles</p>
            {/* tabIndex -1: "Skip to the overview" moves focus here. */}
            <h2 id="overview-title" tabIndex={-1} className="mt-4 text-[clamp(2rem,1.4rem+2.6vw,3.5rem)] leading-[1.04] text-balance outline-none">
              Built for every role in the company.
            </h2>
          </div>
          <dl className="grid grid-cols-1 border-t border-ivory/10 sm:grid-cols-2">
            {ROLE_ROWS.map((role) => (
              <div key={role.id} className="border-b border-ivory/10 py-6 sm:odd:pr-8 sm:even:border-l sm:even:pl-8">
                <dt className="font-serif text-2xl">{ROLE_LABELS[role.id]}</dt>
                <dd className="mt-2 text-sm leading-6 text-sage">{role.text}</dd>
              </div>
            ))}
          </dl>
        </motion.div>

        {/* The topics: a quiet two-column list, no icons. */}
        <motion.div {...REVEAL} className="mt-24 grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="lux-eyebrow">Topics</p>
            <h2 className="mt-4 text-[clamp(1.75rem,1.3rem+1.8vw,2.75rem)] leading-[1.06] text-balance">Training for everything your teams need.</h2>
          </div>
          <ul className="grid grid-cols-1 border-t border-ivory/10 sm:grid-cols-2 sm:gap-x-8">
            {TOPICS.map(([title, description]) => (
              <li key={title} className="border-b border-ivory/10 py-4">
                <p className="text-[0.9375rem] text-ivory">{title}</p>
                <p className="mt-1 text-sm text-sage">{description}</p>
              </li>
            ))}
          </ul>
        </motion.div>

        {/* A direct link to each capability (the real page for the visitor's role). */}
        <motion.nav {...REVEAL} aria-labelledby="overview-links-title" className="mt-24 grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="lux-eyebrow">Go straight there</p>
            <h2 id="overview-links-title" className="mt-4 text-[clamp(1.75rem,1.3rem+1.8vw,2.75rem)] leading-[1.06] text-balance">
              Every capability, one link away.
            </h2>
          </div>
          <ul className="grid grid-cols-1 border-t border-ivory/10 sm:grid-cols-2 sm:gap-x-8">
            {CHAPTERS.map((chapter, index) => {
              const link = chapterLink(chapter, user);
              return (
                <li key={chapter.id} className="border-b border-ivory/10">
                  <Link to={link.to} className="group lux-focus flex items-baseline gap-4 py-4">
                    <span className="font-serif text-sm text-champagne tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.9375rem] text-ivory transition-colors duration-200 group-hover:text-champagne">{chapter.name}</span>
                      <span className="block text-sm text-sage">{link.label}</span>
                    </span>
                    <ArrowUpRight className="size-4 shrink-0 text-ivory/40 transition-colors duration-200 group-hover:text-champagne" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </motion.nav>

        {/* The last call: log in, or go to the role's home page (the main button for the torch cursor). */}
        <motion.div {...REVEAL} className="mt-28 flex flex-col items-start gap-8 border-t border-ivory/10 pt-16 md:flex-row md:items-end md:justify-between">
          <p className="max-w-[22ch] font-serif text-[clamp(2.25rem,1.5rem+3vw,4.25rem)] leading-[1.02] tracking-[-0.03em] text-balance">
            Ready when your company is.
          </p>
          <div className="flex flex-col items-start gap-3">
            <Link to={user ? homePathOf(user) : '/login'} data-cursor-cta="" data-cursor-label="Enter SkillForge" className="lux-btn">
              {user ? 'Go to my home page' : 'Enter SkillForge'}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <p className="text-sm text-sage">Accounts are invite-only. Ask your administrator for an invitation.</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
