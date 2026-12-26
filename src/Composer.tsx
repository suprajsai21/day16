import { useEffect, useId, useState } from 'react';
import { answerText } from '../shared/extras.ts';
import type { Doc } from '../shared/types.ts';
import { useT } from './i18n.ts';
import { Arrow } from './landing/Bits.tsx';
import { localToday } from './useCase.ts';

async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

interface Paper { id: string; title: string; from: Doc['from']; text: string; dataUrl?: string }
let n = 0;
const paperId = () => `doc-${Date.now().toString(36)}-${n++}`;

export function Composer({ first, question, today, busy, onSubmit }: { first: boolean; question?: string; today: string; busy: boolean; onSubmit: (i: { date: string; title: string; story: string; docs: Doc[] }) => void }) {
  const id = useId(), { t } = useT();
  // The case keeps the day of its last entry. If the family comes back later, the count must go on to the real day.
  const [date, setDate] = useState(() => today > localToday() ? today : localToday());
  const [story, setStory] = useState(''), [papers, setPapers] = useState<Paper[]>([]), [error, setError] = useState('');
  const unsaved = story.trim().length > 0 || papers.length > 0;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [unsaved]);
  const set = (pid: string, p: Partial<Paper>) => setPapers(ps => ps.map(x => x.id === pid ? { ...x, ...p } : x));
  const addPhotos = async (files: FileList | null) => {
    setError('');
    for (const f of [...(files ?? [])]) {
      try { const dataUrl = await shrink(f); setPapers(ps => [...ps, { id: paperId(), title: f.name.replace(/\.\w+$/, ''), from: 'family', text: '', dataUrl }]); }
      catch { setError(t('{name} is not a photo we can read. Use a JPG or PNG, or paste the text.', { name: f.name })); }
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (papers.some(p => !p.dataUrl && !p.text.trim())) return setError(t('One paper is empty. Paste its text or remove it.'));
    const note: Doc[] = story.trim() ? [{ id: paperId(), title: question ? 'Your answer' : 'Your note', from: 'family', kind: 'text', text: answerText(question, story.trim()) }] : [];
    const docs = papers.map((p): Doc => ({ id: p.id, title: p.title.trim() || 'Paper', from: p.from, ...(p.dataUrl ? { kind: 'image' as const, dataUrl: p.dataUrl } : { kind: 'text' as const, text: p.text }) }));
    onSubmit({ date, title: first ? 'You started a case' : question ? 'You answered the question' : 'You added what happened next', story: story.trim() || 'Please read the new papers and tell me what to do.', docs: [...note, ...docs] });
    setStory(''); setPapers([]); setError('');
  };
  return (
    <form className="composer" autoComplete="off" onSubmit={submit}>
      <div className="field">
        <label htmlFor={`${id}-story`} className={question && 'asked'}>{question ?? t(first ? 'What happened, and what do you need?' : 'What happened next?')}</label>
        <textarea id={`${id}-story`} rows={5} maxLength={2000} value={story} onChange={e => setStory(e.target.value)} placeholder={question ? '' : t(first ? 'My mother died on 2 December 2026. She had a savings account with a commercial bank. I am the nominee. There is no will and no dispute…' : 'The bank called and asked for…')} />
      </div>
      {papers.map(p => (
        <fieldset key={p.id} className="paper">
          <legend className="label">{t(p.dataUrl ? 'Photo' : 'Paper')}</legend>
          <div className="paper-row">
            <div className="field"><label htmlFor={`${p.id}-t`}>{t('What is it?')}</label><input id={`${p.id}-t`} value={p.title} maxLength={120} onChange={e => set(p.id, { title: e.target.value })} placeholder={t('Letter from the bank…')} /></div>
            <div className="field"><label htmlFor={`${p.id}-f`}>{t('Who wrote it?')}</label><select id={`${p.id}-f`} value={p.from} onChange={e => set(p.id, { from: e.target.value as Doc['from'] })}><option value="bank">{t('The bank')}</option><option value="family">{t('Family, hospital or government')}</option></select></div>
            <button className="chip" type="button" onClick={() => setPapers(ps => ps.filter(x => x.id !== p.id))}>{t('Remove')}</button>
          </div>
          {p.dataUrl ? <img src={p.dataUrl} alt={p.title} /> : <div className="field"><label htmlFor={`${p.id}-x`}>{t('Paste its text')}</label><textarea id={`${p.id}-x`} rows={6} maxLength={20000} value={p.text} onChange={e => set(p.id, { text: e.target.value })} /></div>}
        </fieldset>
      ))}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="field">
        <span className="label">{t('Papers')}</span>
        <div className="actions">
          <button type="button" onClick={() => setPapers(ps => [...ps, { id: paperId(), title: '', from: 'bank', text: '' }])}>{t('Paste a paper')}</button>
          <label className="chip file">{t('Add photos')}<input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={e => { void addPhotos(e.target.files); e.target.value = ''; }} /></label>
        </div>
      </div>
      <div className="field"><label htmlFor={`${id}-d`}>{t('Count the days up to')}</label><input id={`${id}-d`} type="date" required value={date} min={first ? undefined : today} onChange={e => setDate(e.target.value)} /></div>
      <button className="primary" disabled={busy || (!story.trim() && !papers.length)}>{t(first ? 'Start the case' : question ? 'Send the answer' : 'Ask the agent')}<span><Arrow /></span></button>
      <p className="quiet">{t('Hide account and ID numbers you don’t need to share. Photos and pasted text are sent to an AI model to be read.')}</p>
    </form>
  );
}
