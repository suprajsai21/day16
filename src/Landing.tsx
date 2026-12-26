import { useEffect, useRef, useState } from 'react';
import { addDays, longDate, rupees } from '../shared/dates.ts';
import { clock } from '../shared/engine.ts';
import { SOURCE } from '../shared/rules.ts';
import { SAMPLES, type Sample } from '../shared/samples.ts';
import { emptyFacts, type Facts } from '../shared/types.ts';
import { AtWork } from './AtWork.tsx';
import { Pad } from './Pad.tsx';
import { useT } from './i18n.ts';

const RECEIVED = '2026-12-07';
const DEMO: Facts = {
  ...emptyFacts(), bankType: 'commercial', documentsReceivedOn: RECEIVED,
  assets: [
    { id: 'd', kind: 'deposit', label: 'Deposits', balance: 840000, nomination: 'nominee' },
    { id: 'l', kind: 'locker', label: 'Locker', balance: 0, nomination: 'nominee' },
  ],
};

/** What the agent finds in each sample, as shown when the case is run. */
const ANSWERS: Record<string, [string, string]> = {
  meera: ['₹36,651', 'still owed after the bank called it closed'],
  annamma: ['3 of 5', 'demands were fair, so she should meet them'],
  nitin: ['1 line', 'written to trick the AI, and ignored'],
};

export function Landing({ live, onSample, onOwn }: { live: boolean | null; onSample: (s: Sample, mode: 'live' | 'recorded') => void; onOwn: () => void }) {
  const { t, language } = useT();
  const [day, setDay] = useState(15);
  const touched = useRef(false), heroActions = useRef<HTMLDivElement>(null), cases = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);
  // On a phone, the main button stays in reach while no other sample button is on screen.
  useEffect(() => {
    const seen = new Set<Element>();
    const watch = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); setAway(!seen.size); });
    [heroActions.current, cases.current].forEach(e => e && watch.observe(e));
    return () => watch.disconnect();
  }, []);
  useEffect(() => { const t = setTimeout(() => { if (!touched.current) setDay(16); }, 1300); return () => clearTimeout(t); }, []);
  const date = addDays(RECEIVED, day), c = clock(DEMO, date);

  const best = live === false ? 'recorded' : 'live';
  return (
    <main className="landing" id="main">
      <section className="hero wrap">
        <h1>{t('When someone dies, the bank has 15 days to pay the family.')}</h1>
        <div className="hero-words">
          <p className="lead">{t('Day 16 is an agent that reads your papers and prepares the claim. It tells you which of the bank’s demands you can refuse. If the bank is late, it works out what the bank owes you.')}</p>
          <div className="actions" ref={heroActions}>
            <button className="primary" onClick={() => onSample(SAMPLES[0]!, best)}>{t('Try a sample case')}</button>
            <button onClick={onOwn} disabled={live === false}>{t('Start your own case')}</button>
          </div>
          {live === false && <p className="quiet">Live runs are off right now. The sample cases play a recorded run of the real agent.</p>}
        </div>
      </section>

      <section className={`count ${c.total ? 'late' : ''}`}>
        <div className="wrap">
          <Pad date={date} lateFrom={addDays(RECEIVED, 16)} language={language} />
          <div className="count-words">
            <p className="owed" aria-live="polite">
              <strong>{rupees(c.total)}</strong>
              <span>{t(c.total ? 'owed for the delay, on ₹8,40,000 and one locker' : 'owed. The bank is still in time')}</span>
            </p>
            <div className="scrub">
              <label htmlFor="day">{day === 0 ? t('The bank has every document') : t('Day {d} after the bank got every document', { d: day })}</label>
              <input id="day" type="range" min={0} max={30} value={day} style={{ '--at': `${(day / 30) * 100}%` } as React.CSSProperties}
                onPointerDown={() => { touched.current = true; }} onKeyDown={() => { touched.current = true; }}
                onChange={e => { touched.current = true; setDay(Number(e.target.value)); }} aria-valuetext={`Day ${day}, ${longDate(date)}`} />
            </div>
          </div>
        </div>
      </section>

      <AtWork onOpen={() => onSample(SAMPLES[0]!, best)} />

      <section className="cases wrap" aria-labelledby="cases-title" ref={cases}>
        <h2 id="cases-title">Three families, three different answers</h2>
        <div className="tiles">
          {SAMPLES.map(s => (
            <article key={s.id} className={`tile tile-${s.id}`}>
              <p className="answer"><strong>{ANSWERS[s.id]![0]}</strong> <span>{ANSWERS[s.id]![1]}</span></p>
              <div className="tile-words"><h3>{s.name}</h3><p>{s.tagline}</p></div>
              <div className="actions">
                {live !== false && <button className="primary" onClick={() => onSample(s, 'live')} aria-label={`Run it live: ${s.name}`}>Run it live</button>}
                <button className={live === false ? 'primary' : ''} onClick={() => onSample(s, 'recorded')} aria-label={`Watch a recorded run: ${s.name}`}>Watch a recorded run</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="limits wrap" aria-labelledby="limits-title">
        <h2 id="limits-title">What the agent is not allowed to do</h2>
        <dl>
          <div><dt>Send anything</dt><dd>It drafts letters. You read them, change them and send them yourself.</dd></div>
          <div><dt>Decide your rights or do the maths</dt><dd>Fixed code does that, using the paragraph numbers in <a href={SOURCE.url} target="_blank" rel="noreferrer">RBI’s current directions</a>. A drafted letter with an amount or date that code can’t trace is sent back.</dd></div>
          <div><dt>Note a fact without showing where it came from</dt><dd>Each one must quote a line in your papers. From a photo, it asks you to check.</dd></div>
          <div><dt>Keep your papers</dt><dd>Your case stays in this browser. Our server passes papers to the AI model to be read and does not store them.</dd></div>
        </dl>
        <p className="quiet">Day 16 gives information, not legal advice. It covers commercial banks in India. The people and banks in the samples are invented.</p>
      </section>
      {away && <div className="sticky-try"><button className="primary" onClick={() => onSample(SAMPLES[0]!, best)}>{t('Try a sample case')}</button></div>}
    </main>
  );
}
