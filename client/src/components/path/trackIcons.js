// The lucide-react icon of each career track. The API sends a short icon name, and the
// interface picks the icon here, so the data never holds React components.
import {
  BrainCircuit,
  Bug,
  ChartColumn,
  ClipboardList,
  Cloud,
  Handshake,
  Headset,
  Layers,
  Megaphone,
  Monitor,
  Palette,
  Server,
  ShieldCheck,
  Smartphone,
  SquareKanban,
  Users,
  Wallet,
} from 'lucide-react';

/** Icon name (from src/data/careerTracks.js) to icon component. */
export const TRACK_ICONS = {
  layers: Layers,
  monitor: Monitor,
  server: Server,
  smartphone: Smartphone,
  brain: BrainCircuit,
  chart: ChartColumn,
  bug: Bug,
  cloud: Cloud,
  shield: ShieldCheck,
  headset: Headset,
  palette: Palette,
  clipboard: ClipboardList,
  kanban: SquareKanban,
  handshake: Handshake,
  megaphone: Megaphone,
  users: Users,
  wallet: Wallet,
};

/** The icon for a name, with Layers when the name is unknown. */
export function trackIcon(name) {
  return TRACK_ICONS[name] ?? Layers;
}
