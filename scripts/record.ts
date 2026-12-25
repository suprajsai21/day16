/** Runs the sample cases against the live model and saves what really happened, for the "recorded run" option. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { runAgent } from '../server/agent.ts';
import { MODEL, openRouter, usage } from '../server/model.ts';
import { SAMPLES } from '../shared/samples.ts';
import { emptyCase, type AgentEvent, type Doc } from '../shared/types.ts';

/** node scripts/record.ts [sample] [number of scenes to run now]. Finished scenes are kept, so a run can continue later. */
const only = process.argv[2];
let left = Number(process.argv[3] ?? 99);
mkdirSync('public/recordings', { recursive: true });
for (const sample of SAMPLES.filter(s => !only || s.id === only)) {
  let state = emptyCase();
  const file = `public/recordings/${sample.id}.json`;
  const docs: Doc[] = [], scenes: Record<string, { at: number; event: AgentEvent }[]> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).scenes : {};
  for (const scene of sample.scenes) {
    docs.push(...scene.docs);
    const start = Date.now(), done = scenes[scene.id], events = done ?? [];
    if (!done && left-- <= 0) break;
    if (!done) await runAgent({ state, docs, newDocIds: scene.docs.map(d => d.id), today: scene.date, request: scene.request, language: 'English' }, openRouter(), event => events.push({ at: Date.now() - start, event }));
    if (!done) console.log(`\n=== ${sample.id} / ${scene.id} (${((Date.now() - start) / 1000).toFixed(1)}s)`);
    if (!done) for (const { event: e } of events) {
      if (e.type === 'step') console.log(`${e.step.status === 'ok' ? ' ' : '!'} ${e.step.title}\n      why: ${e.step.why}\n      -> ${e.step.result}`);
      if (e.type === 'message') console.log(`  MESSAGE ${e.message.headline}\n      ${e.message.body}\n      NEXT ${e.message.nextStep}`);
      if (e.type === 'question' || e.type === 'error') console.log('  ' + JSON.stringify(e));
    }
    const last = events.at(-1)!.event;
    if (last.type !== 'done') throw new Error(`${scene.id} did not finish`);
    state = structuredClone(last.state);
    const letter = state.letters.at(-1);
    if (!done && (letter?.kind !== scene.expects || letter?.status !== 'waiting')) console.log(`  ?? expected a ${scene.expects} letter, got ${letter?.kind} ${letter?.status}`);
    if (letter?.status === 'waiting') {
      if (!done) console.log(`  LETTER [${letter.kind}] ${letter.subject}\n${letter.paragraphs.map(p => '      ' + p).join('\n')}`);
      letter.status = 'sent';
      if (letter.kind === 'complaint') state.facts.complaintFiledOn = scene.date;
    }
    if (done) continue;
    scenes[scene.id] = structuredClone(events);
    writeFileSync(file, JSON.stringify({ sample: sample.id, model: MODEL, recordedOn: new Date().toISOString().slice(0, 10), language: 'English', scenes }));
  }
}
console.log(`\n${MODEL}: ${usage.calls} calls, $${usage.cost.toFixed(4)}`);
