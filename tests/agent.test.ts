import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ModelError, runAgent, SYSTEM, type CallModel, type ChatMessage } from '../server/agent.ts';
import { emptyCase, type AgentEvent, type RunRequest } from '../shared/types.ts';

const req: RunRequest = { state: emptyCase(), docs: [{ id: 'n', title: 'Note', kind: 'text', from: 'family', text: 'My father died.' }], newDocIds: ['n'], today: '2026-12-14', request: 'Help', language: 'English' };
const call = (name: string, args: object, id = name) => ({ id, type: 'function' as const, function: { name, arguments: JSON.stringify(args) } });
const script = (...turns: object[][]): CallModel => { let i = 0; return async () => ({ role: 'assistant', content: null, tool_calls: (turns[i++] ?? []) as never }); };
const collect = async (m: CallModel) => { const out: AgentEvent[] = []; await runAgent(req, m, e => out.push(e)); return out; };
const bye = call('tell_family', { headline: 'Done', body: 'I read your note.', nextStep: 'Add the passbook.' });

test('runs tools until the family gets an answer', async () => {
  const out = await collect(script([call('read_document', { why: 'w', docId: 'n' })], [bye]));
  assert.deepEqual(out.filter(e => e.type !== 'thinking').map(e => e.type), ['step', 'message', 'done']);
});
test('the instructions hold no rule number that could be copied into a letter', () => { assert.doesNotMatch(SYSTEM, /\bpara(?:graph)?s? \d/i); });
test('the family’s language is asked for in its own script', async () => {
  const { asked, model } = replies([bye]);
  await runAgent({ ...req, language: 'Tamil' }, model, () => {});
  assert.match(String(asked[0]![1]!.content), /in Tamil, in its own script, with English only for names such as SBI/);
});
test('malformed tool arguments are returned to the model and the run continues', async () => {
  const bad = { id: 'x', type: 'function', function: { name: 'read_document', arguments: '{oops' } };
  const out = await collect(script([bad], [bye]));
  assert.equal(out.at(-1)!.type, 'done');
});
test('stops with an error instead of looping forever', async () => {
  const loop: CallModel = async () => ({ role: 'assistant', content: null, tool_calls: [call('check_clock', { why: 'w' })] });
  assert.equal((await collect(loop)).at(-1)!.type, 'error');
});
/** Answers with the scripted turns, or fails with a code. Keeps what it was asked. */
const replies = (...turns: (object[] | number)[]) => {
  const asked: ChatMessage[][] = [];
  const model: CallModel = async m => { asked.push([...m]); const t = turns[asked.length - 1] ?? turns.at(-1)!; if (typeof t === 'number') throw new ModelError(t, 'no'); return { role: 'assistant', content: null, tool_calls: t as never }; };
  return { asked, model };
};
test('carries on in a new conversation when the AI service refuses the first one', async () => {
  const died = { why: 'w', facts: [{ field: 'bankName', value: 'Canara Bank', docId: 'n', quote: 'My father died.' }], assets: [] }, read = call('read_document', { why: 'w', docId: 'n' });
  const { asked, model } = replies([read], [call('record_facts', died)], 400, [read], [bye]);
  const out = await collect(model);
  assert.equal(out.at(-1)!.type, 'done');
  assert.equal(asked[3]!.length, 2);
  assert.match(String(asked[3]![1]!.content), /Canara Bank/);
  assert.deepEqual(out.flatMap(e => e.type === 'step' ? [e.step.tool] : []), ['read_document', 'record_facts'], 'the same paper is shown once');
});
test('gives up when the new conversation is refused too', async () => {
  const { asked, model } = replies(400);
  const last = (await collect(model)).at(-1)!;
  assert.equal(asked.length, 2);
  assert.match(last.type === 'error' ? last.message : '', /code 400.*Try again/);
});
test('a refused account is not asked again', async () => { const { asked, model } = replies(401); await collect(model); assert.equal(asked.length, 1); });
test('a model failure becomes a plain error event', async () => {
  const out = await collect(async () => { throw new Error('secret upstream detail sk-123'); });
  const last = out.at(-1)!;
  assert.equal(last.type, 'error');
  assert.ok(!JSON.stringify(last).includes('sk-123'));
});
