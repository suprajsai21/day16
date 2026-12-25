import { useEffect, useState } from 'react';
import { SAMPLES } from '../shared/samples.ts';
import { Composer } from './Composer.tsx';
import { Landing } from './Landing.tsx';
import { localToday, useCase } from './useCase.ts';
import { Workspace } from './Workspace.tsx';
import { Language, LANGUAGES, translate } from './i18n.ts';

export function App() {
  const api = useCase();
  const [starting, setStarting] = useState(false);
  const { session } = api;
  const sample = SAMPLES.find(s => s.id === session?.sampleId);
  const recorded = session?.entries.at(-1)?.mode === 'recorded', language = recorded ? 'English' : api.language;
  const t = (key: string) => translate(language, key);
  useEffect(() => { document.documentElement.lang = LANGUAGES[language]?.code ?? 'en'; }, [language]);
  const home = () => {
    if (session && !session.sampleId && !confirm(t('Close this case? It is only saved in this browser, so it will be deleted.'))) return;
    api.close(); setStarting(false); scrollTo(0, 0); };
  const own = () => { api.close(); setStarting(true); scrollTo(0, 0); };
  return (
    <Language value={language}>
      <a className="skip" href="#main">Skip to the content</a>
      <header className="top">
        <button className="wordmark" translate="no" onClick={home} aria-label="Day 16, back to the start">Day 16</button>
        {session && <p className="case-name">{sample ? `Sample: ${sample.name}` : t('Your case')}</p>}
        <div className="top-tools">
          {!recorded && <label><span className="sr">Language</span><select value={api.language} onChange={e => api.setLanguage(e.target.value)}>{Object.entries(LANGUAGES).map(([l, { native, code }]) => <option key={l} value={l} lang={code}>{native}</option>)}</select></label>}
          {session && <button onClick={home}>{t('Close case')}</button>}
        </div>
      </header>
      {session ? <Workspace api={api} session={session} onOwn={own} />
        : starting ? <main className="start" id="main"><h1>{t('Start with whatever you have')}</h1><p className="lead">{t('A few sentences are enough. Add a passbook page, a death certificate or the bank’s letter if you have them.')}</p><Composer first today={localToday()} busy={false} onSubmit={i => { api.submitOwn(i); setStarting(false); }} /></main>
          : <Landing live={api.live} onSample={(s, m) => { api.startSample(s, m); scrollTo(0, 0); }} onOwn={() => { setStarting(true); scrollTo(0, 0); }} />}
    </Language>
  );
}
