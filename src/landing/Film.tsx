import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n.ts';
import { FILM } from './film.ts';

function Player({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null), film = useRef<HTMLVideoElement>(null), { t, language } = useT();
  // If the browser will not start it by itself, the person still has the play button.
  useEffect(() => { box.current?.showModal(); film.current?.play().catch(() => {}); }, []);
  const leave = () => box.current?.close();
  return (
    <dialog className="film" ref={box} onClose={onClose} onClick={e => { if (e.target === box.current) leave(); }} aria-label={t('Watch how it works')}>
      <header><h2>{t('Watch how it works')}</h2><button className="chip" onClick={leave}>{t('Close')}</button></header>
      <video ref={film} src={FILM.src} poster={FILM.poster} width={1920} height={1080} controls playsInline preload="metadata" />
      {language !== 'English' && <p className="quiet">{t('The video is in English, with captions.')}</p>}
    </dialog>
  );
}

/** Opens the demo video. Nothing of it is loaded before that, so it costs no data to visitors who do not watch. */
export function Film() {
  const [open, setOpen] = useState(false), { t } = useT();
  return (
    <>
      <button className="film-open" onClick={() => setOpen(true)} aria-haspopup="dialog"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1v10l8-5z" /></svg><span>{t('Watch how it works')}</span><small>{FILM.length}</small></button>
      {open && <Player onClose={() => setOpen(false)} />}
    </>
  );
}
