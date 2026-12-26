import { Fragment, useRef } from 'react';
import { span } from '../stage.ts';
import { useMoves, useReveal, useScroll } from '../useStage.ts';

export const Arrow = () => <svg className="arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.500 8h12M9.500 4l4 4-4 4" /></svg>;

/** Fifteen days, and the one that is late. */
export const Mark = () => (
  <svg className="mark" viewBox="0 0 22 22" aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={2.4 + (i % 4) * 5.73} cy={2.4 + Math.floor(i / 4) * 5.73} r="2.1" className={i === 15 ? 'late' : undefined} />)}
  </svg>
);

/** A heading set in fixed lines. Each line slides up into place the first time it is seen. */
export function Heading({ text, id, className = '' }: { text: string; id?: string; className?: string }) {
  const ref = useReveal<HTMLHeadingElement>();
  return <h2 id={id} ref={ref} className={`big lines ${className}`}>{text.split('\n').map((line, i) => <span key={i}><span style={{ transitionDelay: `${i * 90}ms` }}>{line}{' '}</span></span>)}</h2>;
}

/** A sentence whose words darken one by one as it is scrolled past. */
export function Sentence({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null), moves = useMoves();
  const words = text.split(' ');
  useScroll(ref, 'passing', moves, p => {
    const at = p * (words.length + 5);
    ref.current!.querySelectorAll<HTMLElement>('span').forEach((w, i) => { w.style.opacity = String(.16 + .84 * span(at, i, i + 5)); });
  });
  return <p ref={ref} className="sentence" key={`${moves}`}>{words.map((w, i) => <Fragment key={i}><span>{w}</span>{' '}</Fragment>)}</p>;
}
