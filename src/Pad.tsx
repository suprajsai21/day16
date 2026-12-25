import { useEffect, useRef, useState } from 'react';
import { addDays, daysBetween } from '../shared/dates.ts';
import { LANGUAGES } from './i18n.ts';


const part = (iso: string, locale: string, o: Intl.DateTimeFormatOptions) => new Date(iso + 'T00:00:00Z').toLocaleDateString(locale, { ...o, timeZone: 'UTC' });

function Page({ date, late, locale, className = '', style }: { date: string; late: boolean; locale: string; className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`page ${late ? 'late' : ''} ${className}`} style={style}>
      <div className="page-head"><span>{part(date, 'en-IN', { month: 'long' })}</span><span>{date.slice(0, 4)}</span></div>
      <div className="page-num">{Number(date.slice(8))}</div>
      <div className="page-week">{part(date, locale, { weekday: 'long' })}</div>
    </div>
  );
}

/** A tear-off day calendar. Red is reserved, everywhere in the app, for days the bank is late. */
export function Pad({ date, lateFrom, language = 'English', small = false }: { date: string; lateFrom: string | null; language?: string; small?: boolean }) {
  const [torn, setTorn] = useState<{ key: number; date: string; delay: number }[]>([]);
  const previous = useRef(date), key = useRef(0);
  const locale = LANGUAGES[language]?.locale ?? 'en-IN';
  const isLate = (d: string) => lateFrom !== null && d >= lateFrom;

  useEffect(() => {
    const from = previous.current, gap = daysBetween(from, date);
    previous.current = date;
    if (gap <= 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pages = Math.min(gap, 5);
    const added = Array.from({ length: pages }, (_, i) => ({ key: key.current++, date: addDays(from, Math.round((i * gap) / pages)), delay: i * 90 }));
    setTorn(t => [...t, ...added].slice(-8));
    const timer = setTimeout(() => setTorn(t => t.filter(p => !added.some(a => a.key === p.key))), pages * 90 + 650);
    return () => clearTimeout(timer);
  }, [date]);

  return (
    <div className={`pad ${small ? 'pad-small' : ''}`} role="img" aria-label={part(date, 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
      <div className="pad-stack">
        <Page date={date} late={isLate(date)} locale={locale} />
        {torn.map((p, i) => <Page key={p.key} date={p.date} late={isLate(p.date)} locale={locale} className="torn" style={{ animationDelay: `${p.delay}ms`, zIndex: 20 - i }} />)}
      </div>
    </div>
  );
}
