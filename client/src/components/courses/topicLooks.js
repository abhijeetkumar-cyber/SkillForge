// lucide icons, one per training topic.
import { BadgeDollarSign, Brain, Code2, Handshake, Scale, ShieldCheck, Users } from 'lucide-react';

/**
 * The look of each course topic: an icon (the course "illustration") and the shade of the forest band at
 * the top of its card (CourseArt). Every shade is a deep green of the landing palette, so the cards stay
 * one family; the soft gold icon reads on all of them (about 7:1).
 * The bands are tokens (--sf-band-a to h, src/tokens.css).
 * The keys are the topic ids of RESOURCE_TOPICS in src/constants/resources.js.
 */
export const TOPIC_LOOKS = {
  'hr-policies': { icon: Scale, band: 'bg-(image:--sf-band-a)' },
  'software-engineering': { icon: Code2, band: 'bg-(image:--sf-band-b)' },
  'ai-data': { icon: Brain, band: 'bg-(image:--sf-band-c)' },
  security: { icon: ShieldCheck, band: 'bg-(image:--sf-band-d)' },
  leadership: { icon: Users, band: 'bg-(image:--sf-band-e)' },
  sales: { icon: Handshake, band: 'bg-(image:--sf-band-f)' },
  'finance-operations': { icon: BadgeDollarSign, band: 'bg-(image:--sf-band-g)' },
};

/** The look of a topic, with a plain fallback for a topic that has no entry. */
export function topicLook(topicId) {
  return TOPIC_LOOKS[topicId] ?? { icon: Code2, band: 'bg-(image:--sf-band-a)' };
}
