import { useCallback, useEffect, useRef, useState } from 'react';
import { SAMPLES, type Sample } from '../shared/samples.ts';
import { emptyCase, type AgentEvent, type CaseState, type Doc, type FamilyMessage, type Finding, type Letter, type Question, type RunRequest, type Step } from '../shared/types.ts';

export interface Entry {
  id: string; date: string; title: string; story: string; docIds: string[]; request: string;
  status: 'running' | 'done' | 'error'; mode: 'live' | 'recorded'; busy?: boolean;
  steps: Step[]; findings: Finding[]; letter?: Letter; message?: FamilyMessage; question?: Question; error?: string;
}
export interface Session { sampleId: string | null; today: string; docs: Doc[]; state: CaseState; entries: Entry[]; language: string }
interface Recording { model: string; recordedOn: string; scenes: Record<string, { at: number; event: AgentEvent }[]> }

const KEY = 'day16.case.v1', LANG = 'day16.language';
const savedLanguage = () => { try { return localStorage.getItem(LANG) ?? 'English'; } catch { return 'English'; } };
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const load = (): Session | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
    if (!s?.entries?.length) return null;
    return { ...s, entries: s.entries.map(e => e.status === 'running' ? { ...e, status: 'error', error: 'This step was interrupted. Run it again.' } : e) };
  } catch { return null; }
};
const LOST = 'The connection dropped before the agent finished. Try again.';
/** Our own errors are plain Errors with a sentence to show. Anything else is the browser's wording for a lost connection. */
export const plainError = (e: unknown) => e instanceof Error && e.name === 'Error' ? e.message : LOST;
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, ms);
  signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

async function runLive(req: RunRequest, onEvent: (e: AgentEvent) => void, signal: AbortSignal) {
  const res = await fetch('/api/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req), signal });
  if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The server did not answer. Try again.');
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '', ended = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const parts = buffer.split('\n\n');
    buffer = parts.pop()!;
    for (const p of parts) {
      const data = p.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5)).join('\n');
      if (!data) continue;
      const e = JSON.parse(data) as AgentEvent;
      if (e.type === 'done' || e.type === 'error') ended = true;
      onEvent(e);
    }
  }
  if (!ended) throw new Error(LOST);
}

const recordings = new Map<string, Promise<Recording>>();
const recording = (id: string) => {
  if (!recordings.has(id)) recordings.set(id, fetch(`/recordings/${id}.json`).then(r => { if (!r.ok) throw new Error('The recorded run could not be loaded.'); return r.json() as Promise<Recording>; }));
  return recordings.get(id)!;
};
async function runRecorded(sampleId: string, sceneId: string, onEvent: (e: AgentEvent) => void, signal: AbortSignal) {
  const events = (await recording(sampleId)).scenes[sceneId];
  if (!events) throw new Error('There is no recorded run for this step.');
  let last = 0;
  for (const { at, event } of events) {
    // Steps that arrived together are spaced out so they can be read. Long waits are shortened.
    await wait(event.type === 'step' ? Math.min(Math.max(at - last, 380), 1100) : Math.min(at - last, 700), signal);
    last = at;
    onEvent(event);
  }
}

export function useCase() {
  const [live, setLive] = useState<boolean | null>(null);
  const [session, setSession] = useState<Session | null>(load);
  const [language, setLanguage] = useState(savedLanguage);
  const ref = useRef(session);
  const stop = useRef<AbortController | null>(null);

  const update = useCallback((fn: (s: Session | null) => Session | null) => { ref.current = fn(ref.current); setSession(ref.current); }, []);
  useEffect(() => { fetch('/api/health').then(r => r.json()).then(h => setLive(Boolean(h.live))).catch(() => setLive(false)); return () => stop.current?.abort(); }, []);
  useEffect(() => {
    try { if (session) localStorage.setItem(KEY, JSON.stringify(session)); else localStorage.removeItem(KEY); } catch { /* Photos can exceed browser storage. The case still works until the tab closes. */ }
  }, [session]);

  const patch = useCallback((id: string, fn: (e: Entry) => Entry) => update(s => s && { ...s, entries: s.entries.map(e => e.id === id ? fn(e) : e) }), [update]);

  const execute = useCallback(async (entryId: string, mode: 'live' | 'recorded') => {
    const s = ref.current!;
    const entry = s.entries.find(e => e.id === entryId)!;
    stop.current?.abort();
    const ctl = new AbortController();
    stop.current = ctl;
    const before = new Set(s.state.findings.map(f => f.id)), lettersBefore = new Set(s.state.letters.map(l => l.id));
    patch(entryId, e => ({ ...e, mode, status: 'running', steps: [], findings: [], letter: undefined, message: undefined, question: undefined, error: undefined, busy: false }));

    const absorb = (state: CaseState) => {
      update(x => x && { ...x, state });
      patch(entryId, e => {
        const scene = SAMPLES.find(a => a.id === s.sampleId)?.scenes.find(c => c.id === entryId);
        const fresh = state.letters.filter(l => l.status === 'waiting' && !lettersBefore.has(l.id)).at(-1);
        return { ...e, findings: state.findings.filter(f => !before.has(f.id) && (!scene || e.docIds.includes(f.docId))), ...(fresh ? { letter: fresh } : {}) };
      });
    };
    const onEvent = (ev: AgentEvent) => {
      if (ctl.signal.aborted) return;
      patch(entryId, e => ({ ...e, busy: ev.type === 'busy' }));
      if (ev.type === 'step') { absorb(ev.state); patch(entryId, e => ({ ...e, steps: [...e.steps, ev.step] })); }
      if (ev.type === 'message') patch(entryId, e => ({ ...e, message: ev.message }));
      if (ev.type === 'question') patch(entryId, e => ({ ...e, question: ev.question }));
      if (ev.type === 'done') { absorb(ev.state); patch(entryId, e => ({ ...e, status: 'done' })); }
      if (ev.type === 'error') patch(entryId, e => ({ ...e, status: 'error', error: ev.message }));
    };
    try {
      if (mode === 'recorded') await runRecorded(s.sampleId!, entryId, onEvent, ctl.signal);
      else await runLive({ state: s.state, docs: s.docs, newDocIds: entry.docIds, today: entry.date, request: entry.request, language: s.language }, onEvent, ctl.signal);
    } catch (e) {
      if (!ctl.signal.aborted) patch(entryId, x => ({ ...x, status: 'error', error: plainError(e) }));
    }
  }, [patch, update]);

  const add = useCallback((e: Pick<Entry, 'id' | 'date' | 'title' | 'story' | 'request'>, docs: Doc[], mode: 'live' | 'recorded') => {
    update(s => s && { ...s, today: e.date, docs: [...s.docs, ...docs], entries: [...s.entries, { ...e, docIds: docs.map(d => d.id), status: 'running', mode, steps: [], findings: [] }] });
    void execute(e.id, mode);
  }, [execute, update]);

  const openScene = useCallback((sample: Sample, index: number, mode: 'live' | 'recorded') => {
    const c = sample.scenes[index]!;
    add({ id: c.id, date: c.date, title: c.title, story: c.story, request: c.request }, c.docs, mode);
  }, [add]);

  return {
    live, session,
    startSample(sample: Sample, mode: 'live' | 'recorded') {
      update(() => ({ sampleId: sample.id, today: sample.scenes[0]!.date, docs: [], state: emptyCase(), entries: [], language: mode === 'live' ? language : 'English' }));
      openScene(sample, 0, mode);
    },
    nextScene(mode: 'live' | 'recorded') {
      const s = ref.current!, sample = SAMPLES.find(x => x.id === s.sampleId)!;
      openScene(sample, s.entries.length, mode);
    },
    submitOwn(input: { date: string; title: string; story: string; docs: Doc[] }) {
      if (!ref.current || ref.current.sampleId) update(() => ({ sampleId: null, today: input.date, docs: [], state: emptyCase(), entries: [], language }));
      add({ id: `own-${Date.now()}`, date: input.date, title: input.title, story: '', request: input.story }, input.docs, 'live');
    },
    retry: (id: string, mode: 'live' | 'recorded') => void execute(id, mode),
    editLetter(entryId: string, letter: Letter) {
      update(s => s && { ...s, state: { ...s.state, letters: s.state.letters.map(l => l.id === letter.id ? letter : l) } });
      patch(entryId, e => ({ ...e, letter }));
    },
    approve(entryId: string) {
      update(s => {
        if (!s) return s;
        const entry = s.entries.find(e => e.id === entryId)!, letter = { ...entry.letter!, status: 'sent' as const };
        const facts = letter.kind === 'complaint' ? { ...s.state.facts, complaintFiledOn: entry.date } : s.state.facts;
        return { ...s, state: { ...s.state, facts, letters: s.state.letters.map(l => l.id === letter.id ? letter : l) }, entries: s.entries.map(e => e.id === entryId ? { ...e, letter } : e) };
      });
    },
    language,
    setLanguage(l: string) {
      setLanguage(l);
      try { localStorage.setItem(LANG, l); } catch { /* The choice lasts until the tab closes. */ }
      update(s => s && { ...s, language: l });
    },
    close() { stop.current?.abort(); update(() => null); },
  };
}
export type CaseApi = ReturnType<typeof useCase>;
