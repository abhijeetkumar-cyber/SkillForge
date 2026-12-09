// lucide icons, one per training topic.
import { BadgeDollarSign, Brain, Code2, Handshake, Scale, ShieldCheck, Users } from 'lucide-react';

/**
 * The look of each course topic in the world: an icon (the course "illustration") and the
 * colour of the hill band at the top of its card. Ink text stays readable on every colour.
 * The keys are the topic ids of RESOURCE_TOPICS in src/constants/resources.js.
 */
export const TOPIC_LOOKS = {
  'hr-policies': { icon: Scale, band: 'bg-pink-200' },
  'software-engineering': { icon: Code2, band: 'bg-sky-200' },
  'ai-data': { icon: Brain, band: 'bg-violet-200' },
  security: { icon: ShieldCheck, band: 'bg-grass-300' },
  leadership: { icon: Users, band: 'bg-sun-300' },
  sales: { icon: Handshake, band: 'bg-wood-300' },
  'finance-operations': { icon: BadgeDollarSign, band: 'bg-sand-300' },
};

/** The look of a topic, with a plain fallback for a topic that has no entry. */
export function topicLook(topicId) {
  return TOPIC_LOOKS[topicId] ?? { icon: Code2, band: 'bg-sky-100' };
}
