import { useEffect, useRef, useState } from 'react';

/** The bank's letter from Meera's sample case, with what the agent found in the recorded run. */
const LINES: { text: string; ok: boolean; verdict: string; why: string }[] = [
  { text: '1. Succession Certificate issued by a competent court.', ok: false, verdict: 'Refuse', why: 'Meera is the registered nominee. RBI para 286' },
  { text: '2. Bond of Indemnity on stamp paper.', ok: false, verdict: 'Refuse', why: 'Not needed from a nominee, whatever the amount. RBI para 286' },
  { text: '3. Two guarantors having net worth equal to the claim amount.', ok: false, verdict: 'Refuse', why: 'Not needed from a nominee either. RBI para 286' },
  { text: '4. Self-attested copy of your identity and address proof.', ok: true, verdict: 'Give it', why: 'The bank is right. Every claim needs this' },
  { text: 'Processing will take 25 working days after the above are received.', ok: false, verdict: 'Refuse', why: 'The limit is 15 calendar days. RBI para 319' },
];
const END = LINES.length + 1;

export function AtWork({ onOpen }: { onOpen: () => void }) {
  const [done, setDone] = useState(0);
  const [playing, setPlaying] = useState(false);
  const letter = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setDone(END); return; }
    const watch = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { setPlaying(true); watch.disconnect(); } }, { threshold: .35 });
    if (letter.current) watch.observe(letter.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (done >= END) { setPlaying(false); return; }
    const t = setTimeout(() => setDone(d => d + 1), done ? 850 : 500);
    return () => clearTimeout(t);
  }, [playing, done]);

  return (
    <section className="work wrap" aria-labelledby="work-title">
      <div className="work-top">
        <h2 id="work-title">The bank sent a list. The agent checked every line</h2>
        <p className="lead">Meera’s bank asked for five things. This is what the agent decided in the recorded run of her case, and the rule it used each time.</p>
      </div>
      <ol className="demands" ref={letter}>
        <li className="demands-head"><p>Banyan National Bank, Mylapore. As the total amount is high, kindly submit the following to process your claim:</p></li>
        {LINES.map((l, i) => (
          <li key={l.text} className={`${l.ok ? 'fair' : 'refuse'} ${i < done ? 'checked' : ''} ${playing && i === done ? 'reading' : ''}`}>
            <p>{l.text}</p>
            <div className="verdict"><strong>{l.verdict}</strong><span>{l.why}</span></div>
          </li>
        ))}
      </ol>
      <div className={`result ${done >= END ? 'checked' : ''}`}>
        <p><strong>Then it wrote the reply.</strong> The bank still has until 22 December, and only Meera can send the letter.</p>
        <div className="actions">
          <button className="primary" onClick={onOpen}>Open Meera’s case</button>
          <button onClick={() => { setDone(0); setPlaying(true); }} disabled={playing}>Play again</button>
        </div>
      </div>
    </section>
  );
}
