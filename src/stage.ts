/** The arithmetic behind the scroll scenes. No browser code here, so it can be tested. */
export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
/** Where n sits between two points, from 0 to 1. */
export const span = (n: number, from: number, to: number) => clamp((n - from) / (to - from));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

const FIRST = -1.4, AFTER = .3;
/** Scroll progress to "which card is it": 0 is the first card at rest, 1 the second. */
export const flight = (p: number, n: number) => mix(FIRST, n - 1 + AFTER, p);
/** The scroll progress at which card i is at rest. The opposite of flight. */
export const restAt = (i: number, n: number) => (i - FIRST) / (n - 1 + AFTER - FIRST);

/** One card's place on screen. u is 0 when it is its turn, below 0 while it is still far away, above 0 once it is passing. */
export function cardAt(u: number, side: 1 | -1, phone = false) {
  const calm = Math.sign(u) * Math.abs(u) ** 1.5; // slows down around 0, so there is time to read it
  const scale = u < 0 ? 1 / (1 - calm * 3.4) : 1 + calm * 1.9;
  return {
    scale,
    /** Share of the screen's width, from the centre. */
    x: side * mix(.03, phone ? .09 : .17, span(u, -1, .15)) * (u > 0 ? scale : 1) + side * Math.max(0, calm) * (phone ? 1.6 : .3),
    opacity: Math.min(span(u, -1.15, -.75), 1 - span(u, .42, .8)),
    live: Math.abs(u) < .45,
  };
}

/** How many times a dot must grow, from where it sits, to cover the whole screen. */
export function cover(d: { x: number; y: number; size: number; width: number; height: number }) {
  const far = Math.hypot(Math.max(d.x, d.width - d.x), Math.max(d.y, d.height - d.y));
  return (far * 2.08) / d.size;
}
