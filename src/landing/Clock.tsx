import { useEffect, useRef, useState } from 'react';
import { addDays, rupees } from '../../shared/dates.ts';
import { clock } from '../../shared/engine.ts';
import { DAYS_ALLOWED } from '../../shared/rules.ts';
import { emptyFacts, type Facts } from '../../shared/types.ts';
import { useMoves } from '../useStage.ts';
import { useT } from '../i18n.ts';
import { Heading } from './Bits.tsx';

const RECEIVED = '2026-12-07', LAST = 30, LATE = DAYS_ALLOWED + 1;
const DEMO: Facts = {
  ...emptyFacts(), bankType: 'commercial', documentsReceivedOn: RECEIVED,
  assets: [
    { id: 'd', kind: 'deposit', label: 'Deposits', balance: 840000, nomination: 'nominee' },
    { id: 'l', kind: 'locker', label: 'Locker', balance: 0, nomination: 'nominee' },
  ],
};

export function Clock() {
  const { t, day: write } = useT(), moves = useMoves();
  const [day, setDay] = useState(LATE);
  const touched = useRef(false), box = useRef<HTMLDivElement>(null);
  // The first time it is seen, the days run from 0 to 16 by themselves.
  useEffect(() => {
    if (!moves || !box.current) return;
    let timer = 0;
    const watch = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return;
      watch.disconnect();
      let d = 0;
      const next = () => { if (touched.current) return; setDay(d); if (d < LATE) timer = window.setTimeout(next, ++d === LATE ? 520 : 62); };
      next();
    }, { threshold: .5 });
    watch.observe(box.current);
    return () => { watch.disconnect(); clearTimeout(timer); };
  }, [moves]);
  const date = addDays(RECEIVED, day), c = clock(DEMO, date);
  const hold = () => { touched.current = true; };
  return (
    <section className="clock pad" id="clock" data-tone="tinted" aria-labelledby="clock-title">
      <div className="row-label"><span>({t('The clock')})</span><span className="spare">{write(date)}</span><span>({t('Drag the day')})</span></div>
      <div className="split-head">
        <Heading id="clock-title" text={t('Every late day\ncosts the bank')} />
        <p>{t('The 15 days start on the day the bank has every document. If the bank causes a delay after that, it owes interest on the deposits and ₹5,000 a day for a locker.')}</p>
      </div>
      <div className={`dial ${c.total ? 'late' : ''}`} ref={box}>
        <p className="dial-read" aria-live="polite" aria-atomic="true"><strong>{t('Day {d}', { d: day })}</strong><strong>{rupees(c.total)}</strong></p>
        <div className="ruler">
          <div aria-hidden="true">{Array.from({ length: LAST + 1 }, (_, i) => <i key={i} className={`${i <= day ? (i >= LATE ? 'late' : 'on') : ''} ${i % DAYS_ALLOWED ? '' : 'tall'}`} />)}</div>
          <input type="range" min={0} max={LAST} value={day} data-cursor={t('Drag')} aria-label={t('Day {d} after the bank got every document', { d: day })} aria-valuetext={`${t('Day {d}', { d: day })}, ${write(date)}`}
            onPointerDown={hold} onKeyDown={hold} onChange={e => { hold(); setDay(Number(e.target.value)); }} />
        </div>
        <div className="dial-foot">
          <p>{day === 0 ? t('The bank has every document') : t('Day {d} after the bank got every document', { d: day })}</p>
          <p>{t(c.total ? 'owed for the delay, on ₹8,40,000 and one locker' : 'owed. The bank is still in time')}</p>
        </div>
      </div>
    </section>
  );
}
