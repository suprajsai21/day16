import { useEffect, useRef, useState } from 'react';
import { OMBUDSMAN } from '../../shared/rules.ts';
import { LANGUAGES, useT } from '../i18n.ts';
import { canMove, setMotion, useMoves } from '../useStage.ts';
import { useTheme } from '../useTheme.ts';
import { Arrow, Mark } from './Bits.tsx';
import { Cover } from './Cases.tsx';
import { CODE } from './Method.tsx';

const LINKS: { to: string; name: string; art: React.ReactNode }[] = [
  { to: 'cases', name: 'Cases', art: <Cover id="meera" /> },
  { to: 'letter', name: 'The letter', art: <Cover id="annamma" /> },
  { to: 'clock', name: 'The clock', art: <div className="cover cover-clock"><Mark /></div> },
  { to: 'how', name: 'How it works', art: <div className="cover cover-how"><span>01</span><span>02</span><span>03</span><span>04</span></div> },
  { to: 'limits', name: 'Limits', art: <Cover id="nitin" /> },
  { to: 'questions', name: 'Questions', art: <div className="cover cover-ask">?</div> },
  { to: 'start', name: 'Start your case', art: <div className="cover cover-start"><i /></div> },
];

function IndiaTime() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  return <time>{now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata' })} IST</time>;
}

function Menu({ onClose, onLanguage }: { onClose: () => void; onLanguage: (l: string) => void }) {
  const { t, language } = useT(), [theme, setTheme] = useTheme(), moves = useMoves();
  const box = useRef<HTMLDialogElement>(null), [at, setAt] = useState(0);
  useEffect(() => { box.current?.showModal(); }, []);
  const leave = () => box.current?.close();
  return (
    <dialog className="menu inv" ref={box} onClose={onClose} aria-label={t('Menu')}>
      <div className="bar"><span className="wordmark"><Mark />Day 16</span><button className="menu-button is-open" onClick={leave}>{t('Close')}<i aria-hidden="true" /></button></div>
      <div className="menu-body">
        <nav aria-label={t('Menu')}>
          {LINKS.map((l, i) => <a key={l.to} href={`#${l.to}`} onClick={leave} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)}><span className="label">0{i + 1}</span><b>{t(l.name)}</b></a>)}
        </nav>
        <div className="menu-art" aria-hidden="true">{LINKS.map((l, i) => <div key={l.to} className={i === at ? 'on' : ''}>{l.art}</div>)}</div>
      </div>
      <div className="menu-foot">
        <div className="tongues" role="group" aria-label={t('Language')}>{Object.entries(LANGUAGES).map(([l, { native, code }]) => <button key={l} lang={code} aria-pressed={l === language} onClick={() => onLanguage(l)}>{native}</button>)}</div>
        <div className="shades" role="group" aria-label={t('Colours')}>{(['white', 'black'] as const).map(s => <button key={s} aria-pressed={theme === s} onClick={() => setTheme(s)}>{t(s === 'white' ? 'White' : 'Black')}</button>)}</div>
        <div className="shades"><button onClick={() => { leave(); setMotion(!moves); }}>{t(moves ? 'Turn motion off' : 'Turn motion on')}</button></div>
        <IndiaTime />
        <a href={`tel:${OMBUDSMAN.phone}`}>{t('RBI Ombudsman')} {OMBUDSMAN.phone}</a>
        <a href={CODE} target="_blank" rel="noreferrer">GitHub</a>
      </div>
    </dialog>
  );
}

/** The bar takes the colour of the section now under it. It is see-through at the very top and steps aside while the hero's words grow past it. */
function useTone() {
  const [tone, setTone] = useState('clear');
  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const under = [...document.querySelectorAll<HTMLElement>('main > section, .foot')].find(e => { const r = e.getBoundingClientRect(); return r.top <= 36 && r.bottom > 36; });
      setTone(under?.dataset.tone || (scrollY < 24 || (under?.classList.contains('hero') && canMove()) ? 'clear' : ''));
    };
    const ask = () => { frame ||= requestAnimationFrame(read); };
    // Animations settle a little after the last scroll event, so look once more then.
    let late = 0;
    const scroll = () => { ask(); clearTimeout(late); late = window.setTimeout(ask, 420); };
    read();
    addEventListener('scroll', scroll, { passive: true });
    addEventListener('resize', scroll);
    return () => { cancelAnimationFrame(frame); clearTimeout(late); removeEventListener('scroll', scroll); removeEventListener('resize', scroll); };
  }, []);
  return tone;
}

export function Bar({ onLanguage }: { onLanguage: (l: string) => void }) {
  const { t } = useT(), tone = useTone(), [open, setOpen] = useState(false);
  return (
    <>
      <header className={`bar bar-fixed ${tone}`}>
        <a className="wordmark" href="#main" translate="no" aria-label="Day 16" onClick={e => { e.preventDefault(); scrollTo(0, 0); }}><Mark />Day 16</a>
        <nav aria-label={t('Sections')}>{LINKS.slice(0, 6).map(l => <a key={l.to} href={`#${l.to}`}>{t(l.name)}</a>)}</nav>
        <div className="bar-end"><a className="under" href="#start">{t('Start your case')}<Arrow /></a><button className="menu-button" onClick={() => setOpen(true)} aria-haspopup="dialog">{t('Menu')}<i aria-hidden="true" /></button></div>
      </header>
      {open && <Menu onClose={() => setOpen(false)} onLanguage={onLanguage} />}
    </>
  );
}

/** Keeps the main action in reach between the hero and the start form. A bar on a phone, a pill on a computer. */
export function Quick({ onTry }: { onTry: () => void }) {
  const { t } = useT(), [show, setShow] = useState(false), moves = useMoves();
  useEffect(() => {
    const busy = new Set<Element>();
    const watch = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? busy.add(e.target) : busy.delete(e.target)); setShow(!busy.size); }, { rootMargin: '0px 0px -12% 0px' });
    // It would cover the end of the day slider, and the steps end with the same button. On a computer it would sit on every step.
    document.querySelectorAll(`.hero, .cases, .clock, .begin, .foot, ${innerWidth > 760 ? '.method' : '.then'}`).forEach(e => watch.observe(e));
    return () => watch.disconnect();
  }, [moves]);
  return (
    <div className={`quick ${show ? 'on' : ''}`} inert={!show}>
      <button onClick={onTry}><Mark /><span>{t('Try a sample case')}<small>{t('Invented family, real agent')}</small></span></button>
      <a href="#start">{t('Start your case')}</a>
    </div>
  );
}

/** Over a poster or the ruler, a round label follows the pointer and says what a click does. */
export function Pointer() {
  const ref = useRef<HTMLDivElement>(null), moves = useMoves();
  useEffect(() => {
    if (!moves || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const el = ref.current!;
    let frame = 0, x = 0, y = 0, tx = 0, ty = 0;
    const step = () => {
      x += (tx - x) * .22; y += (ty - y) * .22;
      el.style.transform = `translate(${x}px, ${y}px)`;
      frame = Math.abs(tx - x) + Math.abs(ty - y) > .1 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      const over = (e.target as Element).closest?.<HTMLElement>('[data-cursor]');
      tx = e.clientX; ty = e.clientY;
      if (over && !el.classList.contains('on')) { x = tx; y = ty; }
      if (over) el.firstElementChild!.textContent = over.dataset.cursor!;
      el.classList.toggle('on', !!over);
      frame ||= requestAnimationFrame(step);
    };
    addEventListener('pointermove', move, { passive: true });
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(frame); };
  }, [moves]);
  return <div className="pointer" ref={ref} aria-hidden="true"><span /></div>;
}
