import { useEffect, useRef, useState } from 'react';
import { longDate, shortDate } from '../shared/dates.ts';
import { FORMS, RULES, SOURCE } from '../shared/rules.ts';
import { checkText } from '../shared/guard.ts';
import { formAnswers } from '../shared/extras.ts';
import { useT } from './i18n.ts';
import type { Asset, Doc, Facts, Finding, Letter, Step } from '../shared/types.ts';

/** Puts a link where a translated sentence says {link}. */
export function Linked({ text, children }: { text: string; children: React.ReactNode }) {
  const [before, after] = text.split('{link}');
  return <>{before}{children}{after}</>;
}

export function Rule({ para }: { para: string }) {
  const { t } = useT();
  return (
    <details className="rule" onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.open = false; }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
      <summary>{t('RBI para {n}', { n: para })}</summary>
      <div className="rule-pop"><p>{RULES[para]}</p><a href={SOURCE.url} target="_blank" rel="noreferrer">{t('Read it on RBI’s website')}</a><small>{t('Our summary.')} {SOURCE.version}.</small></div>
    </details>
  );
}

export function Steps({ steps, running, busy, open, onToggle }: { steps: Step[]; running: boolean; busy: boolean; open: boolean; onToggle: () => void }) {
  const { t, language } = useT();
  const reads = steps.filter(s => s.tool === 'read_document' && s.status === 'ok');
  const firstRead = steps.findIndex(s => s.tool === 'read_document' && s.status === 'ok');
  const rows = steps.flatMap((s, i) => s.tool === 'read_document' && s.status === 'ok'
    ? i === firstRead ? [{ ...s, title: reads.length === 1 ? s.title : `Read ${reads.length} papers`, result: reads.length === 1 ? s.result : reads.map(r => r.title.replace(/^Read /, '')).join(', '), why: reads.length === 1 ? s.why : '' }] : []
    : [s]);
  const sentBack = steps.filter(s => s.status === 'rejected').length;
  return (
    <div className="steps">
      <button className="steps-head" onClick={onToggle} aria-expanded={open}>
        <span className="label">{running ? t('The agent is working…') : language !== 'English' ? t('What the agent did, in English') : `What the agent did: ${rows.length} ${rows.length === 1 ? 'step' : 'steps'}${sentBack ? `, ${sentBack} sent back by the checks` : ''}`}</span>
        <span className="label link">{t(open ? 'Hide' : 'Show')}</span>
      </button>
      {open && (
        <ol>
          {rows.map(s => (
            <li key={s.id} className={s.status}>
              <p className="step-title">{s.title}</p>
              {s.why && <p className="step-why">{s.why}</p>}
              <p className="step-result">{s.result}</p>
            </li>
          ))}
          {running && <li className="pending"><p className="step-title">{t(busy ? 'The AI model is busy. Waiting a moment…' : steps.length ? 'Choosing the next step…' : 'Looking at the case…')}</p></li>}
        </ol>
      )}
    </div>
  );
}

export function Findings({ findings, assets }: { findings: Finding[]; assets: Asset[] }) {
  const { t } = useT();
  const label = (id: string) => assets.find(a => a.id === id)?.label ?? t('this account');
  const lead = (f: Finding) => f.verdicts.find(v => v.verdict === 'cannot_ask') ?? f.verdicts.find(v => v.verdict !== 'unclear') ?? f.verdicts[0]!;
  const groups = [
    { key: 'no', title: 'You can refuse', items: findings.filter(f => lead(f).verdict === 'cannot_ask') },
    { key: 'yes', title: 'The bank may ask for this', items: findings.filter(f => ['can_ask', 'one_option'].includes(lead(f).verdict)) },
    { key: 'unclear', title: 'Ask the bank which rule it means', items: findings.filter(f => lead(f).verdict === 'unclear') },
  ].filter(g => g.items.length);
  if (!groups.length) return null;
  return (
    <div className="findings">
      {groups.map(g => (
        <section key={g.key} className={g.key}>
          <h4>{t(g.title)}</h4>
          <ul>{g.items.map(f => {
            const main = lead(f), paras = [...new Set(f.verdicts.filter(v => v.verdict === main.verdict && v.para).map(v => v.para!))];
            const others = f.verdicts.filter(v => v.verdict !== main.verdict && v.verdict !== 'unclear');
            return (
              <li key={f.id}>
                <q>{f.demandText.replace(/^[\s(]*[\da-z][.)]\s*/i, '').replace(/\.$/, '')}</q>
                <p>{t(main.why)}{main.verdict === 'one_option' && ` ${t('You can choose the other.')}`}{others.length > 0 && ` ${t('This is different for {names}.', { names: others.map(o => label(o.assetId)).join(', ') })}`}</p>
                <div className="rules">{paras.map(p => <Rule key={p} para={p} />)}</div>
              </li>
            );
          })}</ul>
        </section>
      ))}
    </div>
  );
}

const APPROVE: Record<Letter['kind'], string> = { claim: 'Approve the claim', reply: 'Approve the reply', complaint: 'Approve the complaint', shortfall: 'Approve the letter', ombudsman: 'Approve the complaint' };

export function LetterSheet({ letter, facts, docs, sample, onEdit, onApprove }: { letter: Letter; facts: Facts; docs: Doc[]; sample: boolean; onEdit: (l: Letter) => void; onApprove: () => void }) {
  const [draft, setDraft] = useState<string | null>(null), { t, language } = useT();
  const warnings = letter.status === 'waiting' ? checkText([letter.subject, ...letter.paragraphs].join('\n'), facts, docs, letter.date) : [];
  const [copied, setCopied] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  const to = letter.kind === 'ombudsman' ? ['The RBI Ombudsman', 'Reserve Bank of India'] : [letter.kind === 'complaint' ? 'The Branch Manager and Grievance Officer' : 'The Branch Manager', facts.bankName ?? 'Name of the bank', facts.branch ?? ''].filter(Boolean);
  const name = facts.claimantName ?? 'Your name';
  const plain = [longDate(letter.date), '', 'To', ...to, '', `Subject: ${letter.subject}`, '', 'Dear Sir or Madam,', '', letter.paragraphs.join('\n\n'), '', 'Yours faithfully,', name].join('\n');
  const print = () => {
    const el = sheet.current!;
    el.classList.add('printing');
    addEventListener('afterprint', () => el.classList.remove('printing'), { once: true });
    window.print();
  };
  const form = letter.kind === 'claim' ? (facts.assets.some(a => a.nomination === 'nominee' || a.nomination === 'survivorship') ? FORMS.nominee : FORMS.noNominee) : null;
  return (
    <div className="letter-wrap">
      {language !== 'English' && <p className="quiet before-letter">{t('This letter is in English for the bank. Read it before you approve it.')}</p>}
      <article className="letter" lang="en" ref={sheet} aria-label={letter.subject}>
        <p className="letter-date">{longDate(letter.date)}</p>
        <p className="letter-to">To<br />{to.map((t, i) => <span key={i}>{t}<br /></span>)}</p>
        <p className="letter-subject">Subject: {letter.subject}</p>
        <p>Dear Sir or Madam,</p>
        {draft === null ? letter.paragraphs.map((p, i) => <p key={i}>{p}</p>) : <textarea aria-label={t('Letter text')} value={draft} onChange={e => setDraft(e.target.value)} rows={18} />}
        <p className="letter-sign">Yours faithfully,<br /><br /><span>{name}</span></p>
        {letter.status === 'sent' && <div className="stamp" aria-hidden="true"><span>Approved</span><span>{shortDate(letter.date)}</span></div>}
      </article>
      {draft === null && warnings.length > 0 && <div className="question letter-warning" role="status"><h3>{t('Check these before you send it')}</h3><ul>{warnings.map(w => <li key={w}>{w}</li>)}</ul></div>}
      <div className="actions letter-actions">
        {draft !== null ? <>
          <button className="primary" disabled={!draft.trim()} onClick={() => { onEdit({ ...letter, paragraphs: draft.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean) }); setDraft(null); }}>{t('Save changes')}</button>
          <button onClick={() => setDraft(null)}>{t('Discard changes')}</button>
        </> : <>
          {letter.status === 'waiting' && <button className="primary" onClick={onApprove}>{language === 'English' ? APPROVE[letter.kind] : t('Approve the letter')}</button>}
          {letter.status === 'waiting' && <button onClick={() => setDraft(letter.paragraphs.join('\n\n'))}>{t('Edit')}</button>}
          <button onClick={print}>{t('Print or save as PDF')}</button>
          <button onClick={() => navigator.clipboard.writeText(plain).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); })}><span aria-live="polite">{t(copied ? 'Copied' : 'Copy text')}</span></button>
        </>}
      </div>
      {form && <p className="quiet"><Linked text={t('Send this with RBI’s standard claim form, {link}, filled in and signed.')}><a href={form.url} target="_blank" rel="noreferrer">{form.name}</a></Linked></p>}
      {form === FORMS.nominee && <details className="form-answers"><summary>{t('Answers for the claim form')}</summary><dl>{formAnswers(facts).map(r => <div key={r.label}><dt>{r.label}</dt><dd className={r.value ? '' : 'blank'}>{r.value ?? t('You fill this in')}</dd></div>)}</dl></details>}
      {letter.status === 'sent' && !sample && <p className="quiet">{t('Send it by email or hand it in at the branch, and keep the acknowledgement. When the bank answers, add its reply below.')}</p>}
    </div>
  );
}

export function DocDialog({ doc, facts, findings, onClose }: { doc: Doc | null; facts: Facts; findings: Finding[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useT();
  useEffect(() => { if (doc && !ref.current?.open) ref.current?.showModal(); if (!doc) ref.current?.close(); }, [doc]);
  const quotes = doc ? [...Object.values(facts.sources), ...facts.assets.flatMap(a => a.source ? [a.source] : [])].filter(s => s.docId === doc.id).map(s => s.quote).concat(findings.filter(f => f.docId === doc.id).map(f => f.demandText)) : [];
  return (
    <dialog ref={ref} className="doc-dialog" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      {doc && <div>
        <header><h2>{t(doc.title)}</h2><button className="chip" onClick={onClose}>{t('Close')}</button></header>
        {doc.kind === 'image' ? <img src={doc.dataUrl} alt={doc.title} /> : <pre>{highlight(doc.text ?? '', quotes)}</pre>}
        {quotes.length > 0 && <p className="quiet">{doc.kind === 'image' ? t('Read from this photo. Please check: {quotes}', { quotes: quotes.join(' / ') }) : t('Highlighted: the lines the agent used.')}</p>}
      </div>}
    </dialog>
  );
}

function highlight(text: string, quotes: string[]) {
  const on = new Array<boolean>(text.length).fill(false);
  for (const q of quotes) {
    const pattern = q.trim().split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
    if (!pattern) continue;
    for (const m of text.matchAll(new RegExp(pattern, 'gi'))) on.fill(true, m.index, m.index + m[0].length);
  }
  const out: React.ReactNode[] = [];
  for (let i = 0; i < text.length;) { let j = i; while (j < text.length && on[j] === on[i]) j++; const t = text.slice(i, j); out.push(on[i] ? <mark key={i}>{t}</mark> : t); i = j; }
  return out;
}
