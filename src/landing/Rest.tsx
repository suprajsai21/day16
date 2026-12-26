import { OMBUDSMAN, SOURCE } from '../../shared/rules.ts';
import type { Doc } from '../../shared/types.ts';
import { Composer } from '../Composer.tsx';
import { localToday } from '../useCase.ts';
import { LANGUAGES, useT } from '../i18n.ts';
import { setMotion, useMoves } from '../useStage.ts';
import { Arrow, Heading, Mark, Sentence } from './Bits.tsx';
import { CODE } from './Method.tsx';

const FACTS: [string, string][] = [
  ['15 days', 'to settle a claim, RBI para 319'],
  ['3 papers', 'are enough with a nominee, para 286'],
  ['10.25%', 'a year at least when late, para 321'],
  ['₹5,000', 'a day for a late locker, para 322'],
];
export function Statement() {
  const { t } = useT();
  return (
    <section className="statement pad">
      <div className="row-label"><span>({t('What it does')})</span><span>({t('Keep scrolling')})</span></div>
      <Sentence text={t('The bank sends a list. Day 16 checks every line against RBI’s rules, counts the days and writes the reply. You decide what goes out.')} />
      <dl className="facts">{FACTS.map(([figure, note]) => <div key={figure}><dt>{t(figure)}</dt><dd>{t(note)}</dd></div>)}</dl>
    </section>
  );
}

const LIMITS: [string, string][] = [
  ['Send anything', 'It only drafts letters. You read each one, change what you like and send it.'],
  ['Decide your rights or do the maths', 'Fixed code does that. A letter with an amount or date the code can’t trace is sent back.'],
  ['Note a fact without its source', 'Each one must quote a line in your papers. From a photo, it asks you to check.'],
  ['Keep your papers', 'Your case stays in this browser. Our server passes papers to the AI model and doesn’t store them.'],
];
export function Limits() {
  const { t } = useT();
  return (
    <section className="limits pad" id="limits" aria-labelledby="limits-title">
      <div className="row-label"><span>({t('Limits')})</span><a href={SOURCE.url} target="_blank" rel="noreferrer">{t('Read RBI’s rules')}<Arrow /></a></div>
      <Heading id="limits-title" text={t('What it is\nnot allowed to do')} />
      <ol>{LIMITS.map(([title, text], i) => <li key={title}><span className="label">(0{i + 1})</span><h3>{t(title)}</h3><p>{t(text)}</p></li>)}</ol>
    </section>
  );
}

const QUESTIONS: [string, string][] = [
  ['Is this legal advice?', 'No. It shows what RBI’s rules say and gives the paragraph, so you can check it or take it to a lawyer.'],
  ['Which banks does it cover?', 'Commercial banks in India. Co-operative banks have their own version of these rules, and so do PPF and other government schemes. If yours is one of those, the agent says so.'],
  ['What if the AI gets something wrong?', 'Your rights, the dates and the money are worked out by plain code, not by the AI. Every fact needs a quote from your papers, and you read each letter before you send it.'],
  ['What happens to my papers?', 'Your case is saved only in this browser. Our server passes your papers to an AI model to be read and doesn’t store them.'],
  ['What if the bank still says no?', 'You can complain to the RBI Ombudsman, free of charge, at cms.rbi.org.in or on 14448. The agent prepares that complaint and tells you the first day you can file it.'],
  ['Which AI does it use?', 'The live site runs Gemma 4 31B. The recorded runs were made with Claude Haiku 5.5. Both gave the same demands, dates and amounts on all six sample steps, because the rules are in code.'],
];
export function Questions() {
  const { t } = useT();
  return (
    <section className="questions pad" id="questions" aria-labelledby="questions-title">
      <Heading id="questions-title" text={t('Questions')} />
      <div>{QUESTIONS.map(([q, a]) => <details key={q} name="questions"><summary>{t(q)}<i aria-hidden="true" /></summary><p>{t(a)}</p></details>)}</div>
    </section>
  );
}

export function Start({ live, onSubmit }: { live: boolean | null; onSubmit: (i: { date: string; title: string; story: string; docs: Doc[] }) => void }) {
  const { t } = useT();
  return (
    <section className="begin inv" id="start" data-tone="inv" aria-labelledby="start-title">
      <div>
        <Heading id="start-title" text={t('Start\nyour case')} />
        <p className="begin-line">{t('Start with whatever you have.')}</p>
        <p className="begin-note">{t('A few sentences are enough. Add a passbook page, a death certificate or the bank’s letter if you have them.')}</p>
        <ul>
          <li><a className="under" href={OMBUDSMAN.portal} target="_blank" rel="noreferrer">{t('RBI Ombudsman')}<Arrow /></a></li>
          <li><a className="under" href={`tel:${OMBUDSMAN.phone}`}>{OMBUDSMAN.phone}</a></li>
          <li><a className="under" href={SOURCE.url} target="_blank" rel="noreferrer">{t('RBI’s rules')}</a></li>
        </ul>
      </div>
      <div>
        {live === false && <p className="notice">{t('Live runs are off right now. The sample cases play a recorded run of the real agent.')}</p>}
        <Composer first today={localToday()} busy={live === false} onSubmit={onSubmit} />
      </div>
    </section>
  );
}

export function Foot({ onLanguage }: { onLanguage: (l: string) => void }) {
  const { t } = useT(), moves = useMoves();
  return (
    <footer className="foot inv" data-tone="inv deep">
      <div className="foot-top">
        <p>{t('Day 16 is a free tool for families in India. It gives information, not legal advice.')}</p>
        <a className="under" href={CODE} target="_blank" rel="noreferrer">{t('Read the code')}<Arrow /></a>
      </div>
      <p className="foot-name" aria-hidden="true"><Mark /><span>Day 16</span></p>
      <div className="foot-columns">
        <nav aria-label={t('Page')}><h2 className="label">({t('Page')})</h2><a href="#cases">{t('Cases')}</a><a href="#letter">{t('The letter')}</a><a href="#clock">{t('The clock')}</a><a href="#how">{t('How it works')}</a><a href="#questions">{t('Questions')}</a></nav>
        <div><h2 className="label">({t('The rules')})</h2><a href={SOURCE.url} target="_blank" rel="noreferrer">{t('RBI directions, 2025')}</a><a href={OMBUDSMAN.url} target="_blank" rel="noreferrer">{t('Ombudsman scheme, 2026')}</a><a href={OMBUDSMAN.portal} target="_blank" rel="noreferrer">{t('File a complaint')}</a></div>
        <div><h2 className="label">({t('Language')})</h2>{Object.entries(LANGUAGES).map(([l, { native, code }]) => <button key={l} lang={code} onClick={() => { onLanguage(l); scrollTo(0, 0); }}>{native}</button>)}</div>
        <div><h2 className="label">({t('Good to know')})</h2><p>{t('The people, banks and account numbers in the samples are invented.')}</p><button onClick={() => setMotion(!moves)}>{t(moves ? 'Turn motion off' : 'Turn motion on')}</button></div>
      </div>
      <div className="foot-end"><span>© 2026 Day 16</span><span>{t('Built for the AI Agent Hackathon 2026')}</span></div>
    </footer>
  );
}
