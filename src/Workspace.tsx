import { useEffect, useRef, useState } from 'react';
import { rupees, shortDate } from '../shared/dates.ts';
import { clock } from '../shared/engine.ts';
import { aiNote, reminder } from '../shared/extras.ts';
import { OMBUDSMAN } from '../shared/rules.ts';
import { SAMPLES } from '../shared/samples.ts';
import { Composer } from './Composer.tsx';
import { LANGUAGES, translate, useT } from './i18n.ts';
import { DocDialog, Findings, LetterSheet, Linked, Steps } from './Parts.tsx';
import { canMove } from './useStage.ts';
import type { CaseApi, Entry, Session } from './useCase.ts';

const NOMINATION = { nominee: 'Nominee registered', survivorship: 'Passes to the survivor', none: 'No nominee', unknown: 'Nominee not known yet' };

function Rail({ session, onDoc }: { session: Session; onDoc: (id: string) => void }) {
  const { facts } = session.state, c = clock(facts, session.today), { t, day } = useT();
  const cells = c.day === null ? 15 : Math.max(15, Math.min(c.day, 30));
  const paid = facts.depositsPaidOn !== null;
  const ics = reminder(facts, session.today);
  const remind = () => {
    const url = URL.createObjectURL(new Blob([ics!], { type: 'text/calendar' }));
    Object.assign(document.createElement('a'), { href: url, download: 'day-16.ics' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [wide] = useState(() => matchMedia('(min-width: 981px)').matches);
  return (
    <aside className="rail" aria-label={t('Case at a glance')}>
      <div className="rail-clock">
        <p className="label">{day(session.today)}</p>
        <p className={`rail-count ${c.daysLate ? 'late' : ''}`} aria-hidden="true">{c.day ?? 0}</p>
        <div>
          <p className={`day-line ${c.daysLate ? 'late' : ''}`}>{c.day === null ? t('The 15 days have not started') : c.status === 'settled' ? t('Settled') : c.status === 'paid_short' ? t('Paid {n} days late', { n: c.daysLate }) : c.daysLate ? t(c.daysLate === 1 ? 'Day {d}, {n} day late' : 'Day {d}, {n} days late', { d: c.day, n: c.daysLate }) : t('Day {d} of 15', { d: c.day })}</p>
          <div className="strip" aria-hidden="true">{Array.from({ length: cells }, (_, i) => <i key={i} className={c.day !== null && i < c.day ? (i >= 15 ? 'late' : 'on') : ''} />)}</div>
          <p className="quiet">{c.deadline ? t(c.daysLate ? 'The limit was {date}' : 'The limit is {date}', { date: day(c.deadline) }) : t('They start on the day the bank has every document.')}</p>
          {ics && <button className="link" onClick={remind}>{t('Remind me on day 16')}</button>}
        </div>
      </div>
      {facts.assets.length > 0 && <dl className="sums">
        <div><dt>{t(paid ? 'Paid by the bank' : 'Held by the bank')}</dt><dd>{rupees(paid ? facts.amountPaid ?? c.principal : c.principal)}</dd></div>
        {c.stillOwed > 0 && <div className="late"><dt>{t('Owed for the delay')}</dt><dd>{rupees(c.stillOwed)}</dd><p>{[c.interest ? t('{a} interest at {r}%', { a: rupees(c.interest), r: c.ratePct! }) : '', c.lockerOwed ? t('{a} for the locker', { a: rupees(c.lockerOwed) }) : ''].filter(Boolean).join(' + ')}</p></div>}
        {c.interest === null && <div className="late"><dt>{t('Interest')}</dt><p>{t('We don’t have the Bank Rate for that date, so no figure is shown.')}</p></div>}
      </dl>}
      {session.docs.length > 0 && <details className="rail-more" open={wide}>
        <summary>{t('Accounts and papers')}</summary>
      {facts.assets.length > 0 && <section><h2 className="label">{t('Accounts')}</h2><ul className="assets">{facts.assets.map(a => (
        <li key={a.id}><div><span>{a.label}</span>{a.kind !== 'locker' && <span>{rupees(a.balance)}</span>}</div>
          <small>{t(a.kind === 'govt_scheme' ? 'Government scheme, not under the 15-day rule' : NOMINATION[a.nomination])}{a.source && !a.source.checked && `. ${t('Read from a photo, please check')}`}</small></li>))}</ul></section>}
      {session.docs.length > 0 && <section><h2 className="label">{t('Papers')}</h2><ul className="papers">{session.docs.map(d => <li key={d.id}><button className="link" onClick={() => onDoc(d.id)}>{t(d.title)}</button></li>)}</ul></section>}
      </details>}
    </aside>
  );
}

function EntryView({ entry, latest, session, api, live }: { entry: Entry; latest: boolean; session: Session; api: CaseApi; live: boolean }) {
  const [open, setOpen] = useState<boolean | null>(null), { t, language, day } = useT();
  const { facts } = session.state;
  const photoFacts = latest ? [
    ...facts.assets.filter(a => a.source && !a.source.checked && entry.docIds.includes(a.source.docId)).map(a => `${a.label}${a.number ? ` ${a.number}` : ''}${a.kind === 'locker' ? '' : `, ${rupees(a.balance)}`}, ${language === 'English' ? NOMINATION[a.nomination].toLowerCase() : t(NOMINATION[a.nomination])}`),
    ...new Set(Object.values(facts.sources).filter(x => !x.checked && entry.docIds.includes(x.docId)).map(x => x.quote)),
  ] : [];
  const running = entry.status === 'running', ref = useRef<HTMLElement>(null);
  useEffect(() => { if (latest && entry.steps.length === 0) ref.current?.scrollIntoView({ behavior: canMove() ? 'smooth' : 'auto', block: 'start' }); }, [latest, entry.steps.length]);
  // The steps are in English, so for other languages they fold away once the answer is ready.
  const shown = running || (latest && language === 'English');
  const planted = session.docs.filter(d => entry.docIds.includes(d.id)).map(d => aiNote(d.text ?? '')).find(Boolean);
  return (
    <section className="entry" ref={ref} aria-busy={running}>
      <header><time className="label" dateTime={entry.date}>({language === 'English' ? shortDate(entry.date) : day(entry.date)})</time><div><h2>{t(entry.title)}</h2><p>{entry.story || t(entry.request)}</p></div></header>
      {entry.mode === 'recorded' && <p className="recorded label">Recorded run of the real agent, played back. Not live.</p>}
      {(running || entry.steps.length > 0) && <Steps steps={entry.steps} running={running} busy={Boolean(entry.busy)} open={open ?? shown} onToggle={() => setOpen(!(open ?? shown))} />}
      <div aria-live="polite">
        {entry.message && <div className="message" lang={LANGUAGES[entry.message.language]?.code ?? 'en'}><h3>{entry.message.headline}</h3><p>{entry.message.body}</p></div>}
        {entry.question && <div className="question"><h3>{entry.question.text}</h3><p>{entry.question.why}</p></div>}
      </div>
      {!running && planted && <div className="question"><h3>{t('This paper has a line written to an AI')}</h3><p><q>{planted}</q></p><p>{t('The agent did not follow it. You have not agreed to anything. Keep this paper, because someone may have wanted to mislead you.')}</p></div>}
      {!running && photoFacts.length > 0 && <div className="question"><h3>{t('Please check what was read from your photos')}</h3><p>{photoFacts.join('. ')}. {t('If something is wrong, say so below.')}</p></div>}
      {!running && <Findings findings={entry.findings} assets={session.state.facts.assets} />}
      {entry.message && <p className="next-step"><strong>{translate(entry.message.language, 'Your next step')}</strong>{entry.message.nextStep}</p>}
      {!running && entry.letter && <LetterSheet letter={entry.letter} facts={session.state.facts} docs={session.docs} sample={session.sampleId !== null} onEdit={l => api.editLetter(entry.id, l)} onApprove={() => api.approve(entry.id)} />}
      {entry.status === 'error' && <div className="failed" role="alert"><p>{language === 'English' ? entry.error : t(entry.error!.replace(/ \(code \d+\)/, ''))}</p><div className="actions">
        {live && <button className="primary" onClick={() => api.retry(entry.id, 'live')}>{t('Try again')}</button>}
        {session.sampleId && <button onClick={() => api.retry(entry.id, 'recorded')}>{t('Watch the recorded run')}</button>}
      </div></div>}
    </section>
  );
}

function Ending({ session, onOther, onOwn, live }: { session: Session; onOther: () => void; onOwn: () => void; live: boolean }) {
  const c = clock(session.state.facts, session.today), { t, day } = useT();
  return (
    <section className="ending inv">
      <h2>{c.stillOwed > 0 ? t('The bank left out {a}, and now it has to answer for it.', { a: rupees(c.stillOwed) }) : t('The bank now has a clear answer.')}</h2>
      {c.ombudsman
        ? <p><Linked text={t('If the bank refuses, the family can go to the RBI Ombudsman, free of charge, at {link}. The last day to complain is {date}, or 90 days after the bank’s last reply if that is later.', { date: day(c.ombudsman.closesOn) })}><a href={OMBUDSMAN.portal} target="_blank" rel="noreferrer">cms.rbi.org.in</a></Linked></p>
        : <p>{t('Once the bank has every paper, the 15 days begin and Day 16 starts counting.')}</p>}
      <div className="actions"><button className="primary" onClick={onOther}>{t('See another family’s case')}</button><button onClick={onOwn} disabled={!live}>{t('Start your own case')}</button></div>
    </section>
  );
}

export function Workspace({ api, session, onOwn }: { api: CaseApi; session: Session; onOwn: () => void }) {
  const [docId, setDocId] = useState<string | null>(null);
  const sample = SAMPLES.find(s => s.id === session.sampleId) ?? null, live = api.live === true;
  const { t, day } = useT(), last = session.entries.at(-1), ready = last?.status === 'done' && (!last.letter || last.letter.status !== 'waiting');
  const next = sample?.scenes[session.entries.length];
  const mode = last?.mode ?? (live ? 'live' : 'recorded');
  return (
    <div className="workspace">
      <Rail session={session} onDoc={setDocId} />
      <main className="thread" id="main">
        {session.entries.map(e => <EntryView key={e.id} entry={e} latest={e === last} session={session} api={api} live={live} />)}
        {sample && next && ready && <section className="onward inv"><p>{t('The letter goes to the sample bank. This is a demo, so nothing leaves this page.')}</p><button className="primary" onClick={() => api.nextScene(mode)}>{t('Turn to {date}', { date: day(next.date) })}</button></section>}
        {sample && !next && ready && <Ending session={session} live={live} onOwn={onOwn} onOther={() => { const other = SAMPLES[(SAMPLES.indexOf(sample) + 1) % SAMPLES.length]!; api.startSample(other, mode); }} />}
        {!sample && last && last.status !== 'running' && <section className="followup"><h2>{t(last.question ? 'Your answer' : 'Add the next thing that happens')}</h2><Composer key={session.entries.length} first={false} question={last.question?.text} today={session.today} busy={false} onSubmit={api.submitOwn} /></section>}
      </main>
      <DocDialog doc={session.docs.find(d => d.id === docId) ?? null} facts={session.state.facts} findings={session.state.findings} onClose={() => setDocId(null)} />
    </div>
  );
}
