// lucide icons, one per training topic.
import { BadgeDollarSign, Brain, Code2, Handshake, Scale, ShieldCheck, Users } from 'lucide-react';

/**
 * The look of each course topic: an icon (the course "illustration") and the shade of the forest band at
 * the top of its card (CourseArt). Every shade is a deep green of the landing palette, so the cards stay
 * one family; the soft gold icon reads on all of them (about 7:1).
 * The keys are the topic ids of RESOURCE_TOPICS in src/constants/resources.js.
 */
export const TOPIC_LOOKS = {
  'hr-policies': { icon: Scale, band: 'bg-[linear-gradient(135deg,#173d32,#24503f)]' },
  'software-engineering': { icon: Code2, band: 'bg-[linear-gradient(135deg,#102c25,#1f4a3c)]' },
  'ai-data': { icon: Brain, band: 'bg-[linear-gradient(135deg,#163a33,#2a5547)]' },
  security: { icon: ShieldCheck, band: 'bg-[linear-gradient(135deg,#173d32,#286b50)]' },
  leadership: { icon: Users, band: 'bg-[linear-gradient(135deg,#1d3a2c,#3a5a3a)]' },
  sales: { icon: Handshake, band: 'bg-[linear-gradient(135deg,#1b3b30,#41583b)]' },
  'finance-operations': { icon: BadgeDollarSign, band: 'bg-[linear-gradient(135deg,#132f28,#2f4f43)]' },
};

/** The look of a topic, with a plain fallback for a topic that has no entry. */
export function topicLook(topicId) {
  return TOPIC_LOOKS[topicId] ?? { icon: Code2, band: 'bg-[linear-gradient(135deg,#173d32,#24503f)]' };
}
