import { useRef } from 'react';
import { span } from '../stage.ts';
import { useMoves, useScroll } from '../useStage.ts';
import { useT } from '../i18n.ts';
import { Arrow } from './Bits.tsx';

export const CODE = 'https://github.com/suprajsai21/day16';
const STEPS: [string, string, string][] = [
  ['Step one', 'Read.', 'The agent opens each paper and notes the facts. Every fact needs a quote from the page. If the quote isn’t there, the fact is refused.'],
  ['Step two', 'Check.', 'It takes each demand to a rules engine written in plain code. The answer comes back with the RBI paragraph: refuse it, give it, or ask the bank which rule it means.'],
  ['Step three', 'Count.', 'The same code counts the 15 days and works out the interest and the locker money, to the rupee.'],
  ['Step four', 'Write.', 'The agent drafts the letter. If an amount, a date or a paragraph can’t be traced, the draft goes back to be written again.'],
];

export function Method({ onTry }: { onTry: () => void }) {
  const { t } = useT(), moves = useMoves();
  const section = useRef<HTMLElement>(null), track = useRef<HTMLOListElement>(null), line = useRef<HTMLElement>(null), pen = useRef<SVGPathElement>(null);
  useScroll(section, 'pinned', moves, p => {
    const tr = track.current!;
    tr.style.transform = `translateX(${(-p * (tr.scrollWidth - tr.clientWidth)).toFixed(1)}px)`;
    line.current!.style.transform = `scaleX(${p})`;
    const drawn = span(p, .8, .98);
    pen.current!.style.strokeDashoffset = String(1 - drawn);
    pen.current!.style.opacity = drawn ? '1' : '0'; // a round line end would show as a lone dot
  });
  const bring = (e: React.FocusEvent) => {
    const s = section.current;
    if (moves && s && e.target.matches(':focus-visible')) scrollTo({ top: s.offsetTop + s.offsetHeight - innerHeight, behavior: 'instant' });
  };
  return (
    <section className="method inv" id="how" ref={section} key={`${moves}`} data-tone="inv" aria-labelledby="how-title">
      <div className="method-stage">
        <div className="row-label"><h2 id="how-title">({t('How it works')})</h2><span className="track-line" aria-hidden="true"><i ref={line} /></span><a href={CODE} target="_blank" rel="noreferrer">{t('Read the code')}<Arrow /></a></div>
        <ol className="steps-track" ref={track}>
          {STEPS.map(([label, word, text], i) => (
            <li key={word}><span className="numeral" aria-hidden="true">0{i + 1}</span><div><p className="label">({t(label)})</p><h3>{t(word)}</h3><p>{t(text)}</p></div></li>
          ))}
          <li className="then">
            <svg className="sign" viewBox="0 0 640 220" aria-hidden="true"><path ref={pen} pathLength="1" d="M22 150C52 118 92 40 118 28s22 22 4 66-44 92-62 88 12-52 64-78 62-14 54 14-8 34 14 20 34-52 48-46-18 52 2 50 32-58 48-52-20 54 2 52 40-62 58-58-22 58 4 54 46-118 76-128 20 28-14 76-38 62-14 54 46-52 62-46-20 50 4 48 30-26 52-30 50 18 112-4" /></svg>
            <div><p className="label">({t('Then')})</p><h3>{t('You sign.')}</h3><p>{t('Read it, change it and send it yourself. Day 16 has no way to send anything.')}</p><button className="pill" onFocus={bring} onClick={onTry}>{t('Try a sample case')}<Arrow /></button></div>
          </li>
        </ol>
      </div>
    </section>
  );
}
