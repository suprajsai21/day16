import { useEffect, useLayoutEffect, useRef } from 'react';
import { SAMPLES } from '../shared/samples.ts';
import { Landing } from './Landing.tsx';
import { Mark } from './landing/Bits.tsx';
import { useCase } from './useCase.ts';
import { Workspace } from './Workspace.tsx';
import { Language, LANGUAGES, translate } from './i18n.ts';

export function App() {
  const api = useCase();
  const toForm = useRef(false);
  const { session } = api;
  const sample = SAMPLES.find(s => s.id === session?.sampleId);
  const recorded = session?.entries.at(-1)?.mode === 'recorded', language = recorded ? 'English' : api.language;
  const t = (key: string, vars?: Record<string, string>) => translate(language, key, vars);
  useLayoutEffect(() => { document.documentElement.lang = LANGUAGES[language]?.code ?? 'en'; }, [language]);
  useEffect(() => {
    if (session || !toForm.current) return;
    toForm.current = false;
    document.getElementById('start')?.scrollIntoView({ behavior: 'instant' });
    document.querySelector<HTMLElement>('#start textarea')?.focus({ preventScroll: true });
  }, [session]);

  const top = () => { history.replaceState(null, '', location.pathname); scrollTo({ top: 0, behavior: 'instant' }); };
  const home = () => {
    if (session && !session.sampleId && !confirm(t('Close this case? It is only saved in this browser, so it will be deleted.'))) return;
    api.close(); top();
  };
  const own = () => { toForm.current = true; api.close(); };
  return (
    <Language value={language}>
      <a className="skip" href="#main">{t('Skip to the content')}</a>
      {session ? <>
        <header className="bar bar-case">
          <button className="wordmark" translate="no" onClick={home} aria-label={t('Day 16, back to the start')}><Mark />Day 16</button>
          <p className="label">({sample ? t('Sample: {name}', { name: sample.name }) : t('Your case')})</p>
          <div className="bar-end">
            {!recorded && <label><span className="sr">{t('Language')}</span><select value={api.language} onChange={e => api.setLanguage(e.target.value)}>{Object.entries(LANGUAGES).map(([l, { native, code }]) => <option key={l} value={l} lang={code}>{native}</option>)}</select></label>}
            <button className="under" onClick={home}>{t('Close case')}</button>
          </div>
        </header>
        <Workspace api={api} session={session} onOwn={own} />
      </> : <Landing live={api.live} onLanguage={api.setLanguage} onSample={(s, m) => { api.startSample(s, m); top(); }} onOwn={i => { api.submitOwn(i); top(); }} />}
    </Language>
  );
}
