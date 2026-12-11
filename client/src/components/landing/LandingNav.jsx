// useState keeps the scroll and menu state. useEffect adds and removes the window listeners.
import { useEffect, useState } from 'react';
// Link opens a page of the app without a full reload.
import { Link } from 'react-router';
// Icons: the menu button, the close button, the arrow on the main button.
import { ArrowUpRight, Menu, X } from 'lucide-react';
// The home page of each role.
import { homePathOf } from '@/constants/portal';
// The login session: user is null when nobody is logged in.
import { useAuth } from '@/hooks/useAuth';
// The jump helper that the navbar and the forest journey share.
import { jumpToSection } from '@/components/landing/landingJump';

// The sections of the landing page the navbar links to (ids of elements on the page).
const SECTIONS = [
  { id: 'introduction', label: 'Platform' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'journey', label: 'How it works' },
  { id: 'overview', label: 'Roles' },
];

// The page scroll (pixels) after which the navbar gets its deep green background.
const SOLID_AFTER = 24;

/**
 * The navbar of the landing page only. It floats over the full-screen hero with no background,
 * and gets a deep green background and a hairline edge once the page scrolls. It has the wordmark,
 * four links to the sections of the page and one main button (log in, or the role's home page).
 * Below 768px the links move into a menu that opens under the bar (Escape closes it).
 */
export default function LandingNav() {
  // The logged-in user, or null.
  const { user } = useAuth();
  // true once the page has scrolled a little: the bar then shows its background.
  const [solid, setSolid] = useState(false);
  // true while the phone menu is open.
  const [open, setOpen] = useState(false);

  // Watch the scroll. React skips the render when the value does not change, so this is cheap.
  useEffect(() => {
    const check = () => setSolid(window.scrollY > SOLID_AFTER);
    check();
    window.addEventListener('scroll', check, { passive: true });
    return () => window.removeEventListener('scroll', check);
  }, []);

  // Escape closes the phone menu.
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  // The main button: the role's home page when logged in, else the login page.
  const cta = user ? { to: homePathOf(user), label: 'Open SkillForge' } : { to: '/login', label: 'Log in' };

  /** A section link: close the menu and let the journey jump there (with its fade in the 3D forest). */
  function go(event, id) {
    event.preventDefault();
    setOpen(false);
    jumpToSection(id);
  }

  return (
    <header
      // data-solid: the background shows (the scroll is past the top, or the menu is open).
      data-solid={solid || open ? '' : undefined}
      className="lux fixed inset-x-0 top-0 z-50 border-b px-5 sm:px-8 border-transparent transition-[background-color,border-color] duration-500 ease-out-strong data-solid:border-ivory/[0.08] data-solid:bg-pine-950/[0.92] motion-reduce:transition-none"
    >
      {/* The same 1280px column as the hero, so the wordmark lines up with the headline. */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 md:h-[4.5rem]">
        {/* The wordmark: the name in the serif, with a small champagne mark. */}
        <Link to="/" aria-label="SkillForge home" className="lux-focus flex items-center gap-2.5" onClick={() => setOpen(false)}>
          <span aria-hidden="true" className="size-2 rotate-45 bg-champagne" />
          <span className="font-serif text-[1.35rem] font-[420] tracking-[-0.02em] text-ivory">SkillForge</span>
        </Link>

        {/* The section links (768px and up). */}
        <nav aria-label="Landing page" className="hidden md:block">
          <ul className="flex items-center gap-8">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  onClick={(event) => go(event, section.id)}
                  className="lux-focus text-[0.8125rem] font-medium tracking-[0.04em] text-ivory/70 transition-colors duration-200 hover:text-ivory"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          {/* The main button. data-cursor-*: the torch cursor's "go" sign and label. */}
          <Link
            to={cta.to}
            data-cursor-cta=""
            data-cursor-label="Enter SkillForge"
            className="lux-focus inline-flex min-h-10 items-center gap-1.5 rounded-full border border-ivory/25 px-4 text-[0.8125rem] font-medium text-ivory transition-[background-color,border-color] duration-200 hover:border-ivory/60 hover:bg-ivory/[0.06]"
          >
            {cta.label}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
          {/* The menu button (below 768px). aria-expanded tells screen readers if the menu is open. */}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? 'Close the menu' : 'Open the menu'}
            className="lux-icon-btn md:hidden"
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* The phone menu: the same links, large, under the bar. */}
      {open && (
        <nav id="landing-menu" aria-label="Landing page" className="border-t border-ivory/[0.08] pt-2 pb-6 md:hidden">
          <ul className="flex flex-col">
            {SECTIONS.map((section) => (
              <li key={section.id} className="border-b border-ivory/[0.06]">
                <a href={`#${section.id}`} onClick={(event) => go(event, section.id)} className="lux-focus block py-4 font-serif text-2xl text-ivory">
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

