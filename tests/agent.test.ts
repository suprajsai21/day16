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
test('a demand answered in an earlier turn is not asked for again', async () => {
  const before = emptyCase();
  before.findings.push({ id: 'old', demand: 'succession_certificate', demandText: 'a succession certificate', docId: 'n', verdicts: [{ assetId: 'a', verdict: 'cannot_ask', para: '286', why: 'x' }] });
  const { model } = replies([call('draft_letter', { why: 'w', kind: 'reply', subject: 'My claim', paragraphs: ['I am the nominee.', 'Please settle my claim.'] })], [bye]), out: AgentEvent[] = [];
  await runAgent({ ...req, state: before }, model, e => out.push(e));
  assert.deepEqual(out.flatMap(e => e.type === 'step' ? [e.step.status] : []), ['ok']);
});
test('a model that gets stuck on one call is heard once', async () => {
  const thin = (i: number) => call('draft_letter', { why: 'w', kind: 'complaint', subject: 'Delay', paragraphs: ['Only one.'] }, `c${i}`), again = (i: number) => call('check_clock', { why: 'w' }, `k${i}`);
  const { asked, model } = replies([again(0), ...Array.from({ length: 39 }, (_, i) => thin(i)), again(1)], [bye]);
  const out = await collect(model);
  assert.deepEqual(out.flatMap(e => e.type === 'step' ? [e.step.tool] : []), ['check_clock', 'draft_letter']);
  const [, , said, ...results] = asked[1]!;
  assert.equal((said as { tool_calls: unknown[] }).tool_calls.length, 2, 'the repeats are left out of the conversation');
  assert.deepEqual(results.map(r => (r as { tool_call_id: string }).tool_call_id), ['k0', 'c0']);
});
test('different calls of one tool in one reply all count', async () => {
  const out = await collect(replies([call('read_document', { why: 'w', docId: 'n' }, 'a'), call('read_document', { why: 'w', docId: 'missing' }, 'b')], [bye]).model);
  assert.equal(out.filter(e => e.type === 'step').length, 2);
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

const letter = (id: string, ...paragraphs: string[]) => call('draft_letter', { why: 'w', kind: 'claim', subject: 'My claim', paragraphs }, id);
const good = (id: string) => letter(id, 'I am the nominee.', 'Please settle my claim.'), promise = call('tell_family', { headline: 'A letter is ready', body: 'I have drafted a letter.', nextStep: 'Please approve it.' }, 'p');
const kinds = (out: AgentEvent[]) => out.filter(e => e.type !== 'thinking').map(e => e.type === 'step' ? `${e.step.tool} ${e.step.status}` : e.type);
test('the family does not hear about a letter that was sent back', async () => {
  for (const first of [[letter('a', 'Too short.'), promise], [promise, letter('a', 'Too short.')]]) {
    const { asked, model } = replies(first, [good('b'), promise]);
    assert.deepEqual(kinds(await collect(model)), ['draft_letter rejected', 'tell_family rejected', 'draft_letter ok', 'message', 'done']);
    assert.match(String((asked[1]!.at(-1) as { content: string }).content), /no letter yet/);
  }
});
test('a letter that is wrong for today may be left out, once the agent has read why', async () => {
  const early = call('draft_letter', { why: 'w', kind: 'complaint', subject: 'Delay', paragraphs: ['You are late.', 'Please pay.'] }, 'a');
  assert.deepEqual(kinds(await collect(replies([early, promise], [bye]).model)), ['draft_letter rejected', 'tell_family rejected', 'message', 'done']);
});
test('a question that was sent back holds the summary back once', async () => {
  const odd = call('ask_family', { why: 'w', question: 'Was it on 1 January 2001?' }, 'q');
  assert.deepEqual(kinds(await collect(replies([odd, promise], [bye]).model)), ['ask_family rejected', 'tell_family rejected', 'message', 'done']);
});
test('a letter that passed once can be promised, even if a second draft fails', async () => {
  assert.deepEqual(kinds(await collect(replies([good('a')], [letter('b', 'Too short.')], [promise]).model)), ['draft_letter ok', 'draft_letter rejected', 'message', 'done']);
});
test('an agent that never fixes its letter ends with an error, not with a promise', async () => {
  const out = await collect(async () => ({ role: 'assistant', content: null, tool_calls: [letter('a', 'Too short.'), promise] }));
  assert.equal(out.at(-1)!.type, 'error');
  assert.ok(!out.some(e => e.type === 'message'));
});
test('an empty reply is not sent back to the AI service, and the turns still alternate', async () => {
  const { asked, model } = replies([], [bye]);
  await collect(model);
  assert.deepEqual(asked[1]!.map(m => m.role), ['system', 'user', 'assistant', 'user']);
  assert.ok(asked[1]![2]!.content);
  assert.match(String(asked[1]!.at(-1)!.content), /tell_family/);
});
test('an agent that asks the family for what its letter lacks may finish without the letter', async () => {
  // From a live run in Tamil on 26 December 2026: the summary was held back ten times and the run failed.
  const blank = letter('a', 'I hold account [number].', 'Please settle my claim.'), question = call('ask_family', { why: 'w', question: 'What is the account number?' }, 'q');
  const wait = call('tell_family', { headline: 'One question', body: 'I need the account number for the letter.', nextStep: 'Please answer the question.' }, 't');
  assert.deepEqual(kinds(await collect(replies([blank], [question], [wait]).model)), ['draft_letter rejected', 'ask_family ok', 'question', 'message', 'done']);
  assert.deepEqual(kinds(await collect(replies([blank], [question, wait], [wait]).model)), ['draft_letter rejected', 'ask_family ok', 'question', 'tell_family rejected', 'message', 'done']);
});
test('a held summary repeats what is wrong with the letter', async () => {
  const { asked, model } = replies([letter('a', 'I hold account [number].', 'Please settle my claim.')], [promise], [good('b')], [promise]);
  await collect(model);
  assert.match(String(asked[2]!.at(-1)!.content), /placeholder.*without its number/);
});
