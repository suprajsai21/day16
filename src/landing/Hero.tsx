import { useEffect, useRef } from 'react';
import { cover, span } from '../stage.ts';
import { setMotion, useMoves, useScroll } from '../useStage.ts';
import { LANGUAGES, useT } from '../i18n.ts';
import { Arrow } from './Bits.tsx';
import { Film } from './Film.tsx';

/** The headline in three lines. A * marks the letter o that holds the dot. Without one, the dot is a full stop. */
const LINES: Record<string, [string, string, string]> = {
  English: ['The bank has', '15 days t* pay', 'the family'],
  Hindi: ['बैंक को 15 दिन में', 'परिवार को पैसा', 'देना होता है'],
  Tamil: ['வங்கி 15 நாட்களில்', 'குடும்பத்துக்குப்', 'பணம் தர வேண்டும்'],
  Telugu: ['బ్యాంకు 15 రోజుల్లో', 'కుటుంబానికి', 'డబ్బు ఇవ్వాలి'],
  Bengali: ['ব্যাংককে 15 দিনের', 'মধ্যে পরিবারকে', 'টাকা দিতে হয়'],
};

export function Hero({ onTry, onLanguage }: { onTry: () => void; onLanguage: (l: string) => void }) {
  const { t, language } = useT(), moves = useMoves();
  const section = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), title = useRef<HTMLHeadingElement>(null), dot = useRef<HTMLElement>(null);
  const top = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null);
  const look = useRef({ x: 0, y: 0 }), progress = useRef(0);

  // Scrolling dives into the dot: the words grow around it while it fills the screen and becomes the next section.
  const draw = (p: number) => {
    const d = dot.current, h = title.current, s = stage.current;
    if (!d || !h || !s) return;
    progress.current = p;
    let x = d.offsetWidth / 2, y = d.offsetHeight / 2;
    for (let n: HTMLElement | null = d; n && n !== h; n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft; y += n.offsetTop; }
    const width = s.clientWidth, height = s.clientHeight, z = span(p, .04, .9), to = z ** 1.6;
    const whole = cover({ x: width / 2, y: height / 2, size: d.offsetWidth, width, height }) ** to, words = whole ** .36;
    h.style.transformOrigin = `${x}px ${y}px`;
    h.style.transform = `translate(${(width / 2 - h.offsetLeft - x) * to}px, ${(height / 2 - h.offsetTop - y) * to}px) scale(${words})`;
    d.style.transform = `translate(${look.current.x * (1 - z)}px, ${look.current.y * (1 - z)}px) scale(${whole / words})`;
    const quiet = String(1 - span(p, .02, .2));
    top.current!.style.opacity = quiet; foot.current!.style.opacity = quiet;
    foot.current!.style.pointerEvents = p > .15 ? 'none' : '';
    // By now the dot fills the screen, so the stage can fade: the next section waits underneath in the same colour.
    s.style.opacity = String(1 - span(p, .92, 1));
    s.style.visibility = p > .998 ? 'hidden' : '';
    section.current!.dataset.tone = z > .9 ? 'inv' : z > .3 ? 'away' : '';
  };
  useScroll(section, 'pinned', moves, draw);
  useEffect(() => { if (moves) draw(progress.current); });

  // The dot looks toward the pointer.
  useEffect(() => {
    if (!moves || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    let frame = 0, goal = { x: 0, y: 0 };
    const step = () => {
      const now = look.current, dx = goal.x - now.x, dy = goal.y - now.y;
      look.current = { x: now.x + dx * .16, y: now.y + dy * .16 };
      if (progress.current < .1) draw(progress.current);
      frame = Math.abs(dx) + Math.abs(dy) > .05 ? requestAnimationFrame(step) : 0;
    };
    const move = (e: PointerEvent) => {
      const eye = dot.current?.parentElement?.getBoundingClientRect();
      if (!eye || progress.current > .1) return;
      const dx = e.clientX - (eye.left + eye.width / 2), dy = e.clientY - (eye.top + eye.height / 2), far = Math.hypot(dx, dy) || 1, reach = eye.height * .085 * Math.min(1, far / 160);
      goal = { x: (dx / far) * reach, y: (dy / far) * reach };
      if (!frame) frame = requestAnimationFrame(step);
    };
    addEventListener('pointermove', move, { passive: true });
    return () => { removeEventListener('pointermove', move); cancelAnimationFrame(frame); };
  }, [moves]);

  const lines = LINES[language] ?? LINES.English!;
  const eye = <i className="dot" ref={dot} />;
  return (
    <section className="hero" ref={section} key={`${moves}`}>
      <div className="hero-stage" ref={stage}>
        <div className="hero-top row-label" ref={top}>
          <span>({t('When someone dies')})</span>
          <div className="tongues" role="group" aria-label={t('Language')}>
            {Object.entries(LANGUAGES).map(([l, { native, code }]) => <button key={l} lang={code} aria-pressed={l === language} onClick={() => onLanguage(l)}>{native}</button>)}
          </div>
        </div>
        <h1 ref={title} key={language}>
          <span className="sr">{t('When someone dies, the bank has 15 days to pay the family.')}</span>
          {lines.map((line, i) => {
            const [before, after] = line.split('*');
            return <span className="line" key={i} aria-hidden="true"><span>{after === undefined ? <>{line}{i === 2 && !lines.some(l => l.includes('*')) && <span className="eye stop">{eye}</span>}</> : <>{before}<span className="eye">o{eye}</span>{after}</>}</span></span>;
          })}
        </h1>
        <div className="hero-foot" ref={foot}>
          <p>{t('Day 16 is an agent that reads your papers and prepares the claim. It tells you which of the bank’s demands you can refuse. If the bank is late, it works out what the bank owes you.')}</p>
          <div className="hero-ways"><button className="pill" onClick={onTry}>{t('Try a sample case')}<Arrow /></button><Film /></div>
          {moves ? <span className="label">({t('Scroll for three cases')})</span> : <button className="label" onClick={() => setMotion(true)}>({t('Motion is off. Turn it on')})</button>}
        </div>
      </div>
    </section>
  );
}
