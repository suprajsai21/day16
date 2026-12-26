import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import { clamp } from './stage.ts';

// The device's own setting decides whether the page moves, until someone uses the switch on the page.
// The class "moves" on <html> turns the motion on in the styles.
const KEY = 'day16.motion', device = matchMedia('(prefers-reduced-motion: no-preference)'), listeners = new Set<() => void>();
let choice: string | null = null;
try { choice = localStorage.getItem(KEY); } catch { /* private windows may refuse */ }
export const canMove = () => choice ? choice === 'on' : device.matches;
const changed = () => { document.documentElement.classList.toggle('moves', canMove()); listeners.forEach(l => l()); };
changed();
device.addEventListener('change', changed);

/** Used by the switch. The page starts again from the top, because its length changes. */
export function setMotion(on: boolean) {
  choice = on ? 'on' : 'off';
  try { localStorage.setItem(KEY, choice); } catch { /* the choice lasts until the tab closes */ }
  changed();
  scrollTo({ top: 0, behavior: 'instant' });
}
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useMoves = () => useSyncExternalStore(listen, canMove);

/** pinned: how far through a tall section with a sticky stage. passing: how far an element has travelled up the screen. */
const measure = {
  pinned: (r: DOMRect) => clamp(-r.top / Math.max(1, r.height - innerHeight)),
  passing: (r: DOMRect) => clamp((innerHeight * .86 - r.top) / Math.max(1, r.height + innerHeight * .36)),
};

/**
 * Calls draw with a scroll position from 0 to 1. It eases toward the real position, so a mouse wheel doesn't jump,
 * writes straight to the elements instead of re-rendering, and sleeps while the section is off screen.
 */
export function useScroll<T extends HTMLElement>(ref: RefObject<T | null>, kind: keyof typeof measure, on: boolean, draw: (p: number) => void) {
  const latest = useRef(draw);
  latest.current = draw;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const target = () => measure[kind](el.getBoundingClientRect());
    let now = target(), frame = 0, before = 0, near = true;
    const step = (time: number) => {
      const to = target(), gap = to - now;
      now = Math.abs(gap) < .0003 ? to : now + gap * (1 - Math.exp(-Math.min(50, before ? time - before : 16) / 85));
      before = time;
      latest.current(now);
      frame = now === to ? 0 : requestAnimationFrame(step);
    };
    const wake = () => { if (near && !frame) { before = 0; frame = requestAnimationFrame(step); } };
    const watch = new IntersectionObserver(([e]) => { near = e!.isIntersecting; wake(); }, { rootMargin: '30% 0%' });
    watch.observe(el);
    latest.current(now);
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', wake);
    return () => { watch.disconnect(); cancelAnimationFrame(frame); removeEventListener('scroll', wake); removeEventListener('resize', wake); };
  }, [ref, kind, on]);
}

/** Adds the class "in" once, the first time an element comes into view. */
export function useReveal<T extends HTMLElement>(share = .3) {
  const ref = useRef<T>(null), moves = useMoves();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.toggle('in', !moves);
    if (!moves) return;
    const watch = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { el.classList.add('in'); watch.disconnect(); } }, { threshold: share, rootMargin: '0px 0px -8% 0px' });
    watch.observe(el);
    return () => watch.disconnect();
  }, [share, moves]);
  return ref;
}
