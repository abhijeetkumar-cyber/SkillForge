// motion reveals each section once when it scrolls into view.
import { motion } from 'motion/react';
// The arrow of each capability row.
import { ArrowRight } from 'lucide-react';
// The six capability places and their acts.
import { ACTS, CHAPTERS } from '@/components/forest/forestStory';
// cn joins class names.
import { cn } from '@/lib/cn';

// The strong ease-out curve of the app (index.css --ease-out-strong).
const EASE_OUT = [0.23, 1, 0.32, 1];

/**
 * The reveal of a section: the block fades in, then its lines rise 18px one after another
 * (90ms apart). It plays once. Inside MotionConfig reducedMotion="user" (PublicLayout), "reduce
 * motion" keeps only the fade.
 */
const BLOCK = { hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.5, staggerChildren: 0.09, delayChildren: 0.05 } } };
const LINE = { hidden: { opacity: 0, y: 18 }, shown: { opacity: 1, y: 0, transition: { duration: 0.8, ease: EASE_OUT } } };

/** The shared frame of a section: the reveal, and the panel that keeps the text easy to read. */
function Reveal({ as = 'div', className, children, ...rest }) {
  const Tag = motion[as];
  return (
    <Tag initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.25 }} variants={BLOCK} className={className} {...rest}>
      {children}
    </Tag>
  );
}

/** A section heading: the eyebrow and the serif h2. tabIndex -1: a navbar jump can move focus here. */
function SectionHeading({ id, eyebrow, title, className }) {
  return (
    <>
      <motion.p variants={LINE} className="lux-eyebrow">
        {eyebrow}
      </motion.p>
      <motion.h2 variants={LINE} id={`${id}-title`} tabIndex={-1} className={cn('mt-4 text-[clamp(2rem,1.4rem+2.6vw,3.5rem)] leading-[1.04] text-balance outline-none', className)}>
        {title}
      </motion.h2>
    </>
  );
}

// Three facts about SkillForge. Each one is true in the app today.
const FACTS = [
  { value: '4', label: 'roles', text: 'Trainee, Manager, Trainer and Admin, each with their own pages.' },
  { value: 'Invite', label: 'only', text: 'No public sign-up. An administrator invites every person.' },
  { value: 'Checked', label: 'progress', text: 'A lesson completes only after its reading, watching or quiz checks.' },
];

/**
 * Section 2, the introduction: one statement about SkillForge and three facts.
 * className: the step height in the 3D story (the plain page leaves it out).
 */
export function IntroductionSection({ className }) {
  return (
    <section id="introduction" aria-labelledby="introduction-title" className={cn('scroll-mt-24 px-5 sm:px-8', className)}>
      <Reveal className="lux-panel pointer-events-auto mx-auto max-w-5xl p-7 sm:p-12">
        <SectionHeading id="introduction" eyebrow="I · The platform" title="One calm place for everything your company teaches." className="max-w-[20ch]" />
        <motion.p variants={LINE} className="mt-6 max-w-2xl text-base leading-relaxed text-pretty text-ivory/75 sm:text-lg">
          SkillForge follows each person from the first invitation to the final certificate. Training is assigned, not chosen at random, and progress counts only when the work is real.
        </motion.p>
        {/* The facts: a row of three with hairlines between them (a column on phones). */}
        <motion.dl variants={LINE} className="mt-10 grid grid-cols-1 border-t border-ivory/10 sm:grid-cols-3">
          {FACTS.map((fact) => (
            <div key={fact.label} className="border-b border-ivory/10 py-6 sm:border-b-0 sm:border-l sm:px-6 sm:first:border-l-0 sm:first:pl-0">
              <dt className="font-serif text-3xl text-ivory">
                {fact.value} <span className="text-champagne italic">{fact.label}</span>
              </dt>
              <dd className="mt-2 text-sm leading-6 text-sage">{fact.text}</dd>
            </div>
          ))}
        </motion.dl>
      </Reveal>
    </section>
  );
}

/**
 * Section 3, the capabilities: an editorial index of the six places, not a grid of cards.
 * Each row names the capability and its act; a press goes to that place in the journey.
 * onGo(index): go to the place (ForestJourney's goTo).
 */
export function CapabilitiesSection({ onGo, className }) {
  return (
    <section id="capabilities" aria-labelledby="capabilities-title" className={cn('scroll-mt-24 px-5 sm:px-8', className)}>
      <Reveal className="lux-panel pointer-events-auto mx-auto max-w-5xl p-7 sm:p-12">
        <SectionHeading id="capabilities" eyebrow="Capabilities" title="Six capabilities. One platform." />
        <motion.p variants={LINE} className="mt-5 max-w-xl text-base leading-relaxed text-ivory/75">
          The serpent visits each one in the forest. Choose one to go straight to it.
        </motion.p>
        <motion.ol variants={LINE} className="mt-9 border-t border-ivory/10">
          {CHAPTERS.map((chapter, index) => (
            <li key={chapter.id} className="border-b border-ivory/10">
              {/* data-cursor-label: the torch cursor's label over the row. */}
              <button
                type="button"
                onClick={() => onGo(index)}
                data-cursor-label="Discover"
                className="group lux-focus grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 py-4 text-left sm:grid-cols-[3.5rem_minmax(0,17rem)_minmax(0,1fr)_auto] sm:py-5"
              >
                <span className="font-serif text-sm text-champagne tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                <span className="font-serif text-lg text-ivory transition-colors duration-200 group-hover:text-champagne sm:text-2xl">{chapter.name}</span>
                {/* The headline only from 640px: on phones the row stays one short line. */}
                <span className="hidden text-sm leading-6 text-sage sm:block">{chapter.headline}</span>
                <span className="flex items-center gap-2 text-[0.6875rem] tracking-[0.18em] text-ivory/50 uppercase">
                  <span className="hidden lg:inline">{ACTS[chapter.act].number}</span>
                  <ArrowRight className="size-4 transition-transform duration-300 ease-out-strong group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
                </span>
              </button>
            </li>
          ))}
        </motion.ol>
      </Reveal>
    </section>
  );
}

// The five steps of the learning journey. Each one is how the app works today.
const JOURNEY = [
  { title: 'Invitation', text: 'An administrator invites the person by email. The account starts with the right role and department.' },
  { title: 'A personal path', text: 'Mandatory courses and the courses a manager or trainer assigns form one path, in order, with due dates.' },
  { title: 'Learning with checks', text: 'Read to the end, watch the video, answer the questions. Credit comes only for checked work.' },
  { title: 'Final assessment', text: 'Every course ends with a final quiz and a final assignment. The trainer passes the work or returns it with feedback.' },
  { title: 'Completion', text: 'The course completes, the next one opens, and the certificate shows on the profile.' },
];

/**
 * Section 4, how the learning journey works: five steps on a thin vertical line.
 * className: the step height in the 3D story (the plain page leaves it out).
 */
export function JourneySection({ className }) {
  return (
    <section id="journey" aria-labelledby="journey-title" className={cn('scroll-mt-24 px-5 sm:px-8', className)}>
      <Reveal className="lux-panel pointer-events-auto mx-auto grid max-w-5xl gap-10 p-7 sm:p-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <SectionHeading id="journey" eyebrow="How it works" title="From invitation to certificate." />
          <motion.p variants={LINE} className="mt-5 max-w-sm text-base leading-relaxed text-ivory/75">
            Five steps, the same for every trainee. Managers and trainers see each step as it happens.
          </motion.p>
        </div>
        {/* The steps: numbers on a hairline. */}
        <motion.ol variants={LINE} className="relative border-l border-ivory/15">
          {JOURNEY.map((step, index) => (
            <li key={step.title} className="relative pb-7 pl-8 last:pb-0">
              {/* The marker on the line. */}
              <span aria-hidden="true" className="absolute top-2 -left-[4.5px] size-2 rotate-45 bg-champagne" />
              <p className="font-serif text-xl text-ivory">
                <span className="mr-3 text-sm text-champagne tabular-nums">{String(index + 1).padStart(2, '0')}</span>
                {step.title}
              </p>
              <p className="mt-1.5 text-sm leading-6 text-sage">{step.text}</p>
            </li>
          ))}
        </motion.ol>
      </Reveal>
    </section>
  );
}
