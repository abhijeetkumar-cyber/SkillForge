// motion animates the entrance when the part scrolls into view.
import { motion } from 'motion/react';
// The role values: only trainees get the entrance (staff pages have no motion).
import { ROLES } from '@/constants/roles';
// The login session.
import { useAuth } from '@/hooks/useAuth';

/**
 * A part of a learner page that fades in and rises 16px the first time it scrolls into view (once; it
 * never plays again on that visit). delay staggers parts that show together (seconds).
 * Inside AppLayout's MotionConfig reducedMotion="user": with "less motion" only the fade plays.
 * Staff on their own training pages see the part at once, with no motion.
 * as: the element to render ("div" by default; "section", "li" ...). Other props go to the element.
 */
export default function Reveal({ as = 'div', delay = 0, children, ...props }) {
  const { user } = useAuth();
  // Staff: the plain element.
  if (user?.role !== ROLES.EMPLOYEE) {
    const Plain = as;
    return <Plain {...props}>{children}</Plain>;
  }
  // motion.section, motion.li ...: the motion version of the element.
  const Component = motion[as] ?? motion.div;
  return (
    <Component
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      // once: play only the first time; amount: start when a fifth of the part shows.
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.7, delay, ease: [0.23, 1, 0.32, 1] }}
      {...props}
    >
      {children}
    </Component>
  );
}
