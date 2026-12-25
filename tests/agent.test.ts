import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAgent, type CallModel } from '../server/agent.ts';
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
test('malformed tool arguments are returned to the model and the run continues', async () => {
  const bad = { id: 'x', type: 'function', function: { name: 'read_document', arguments: '{oops' } };
  const out = await collect(script([bad], [bye]));
  assert.equal(out.at(-1)!.type, 'done');
});
test('stops with an error instead of looping forever', async () => {
  const loop: CallModel = async () => ({ role: 'assistant', content: null, tool_calls: [call('check_clock', { why: 'w' })] });
  assert.equal((await collect(loop)).at(-1)!.type, 'error');
});
test('a model failure becomes a plain error event', async () => {
  const out = await collect(async () => { throw new Error('secret upstream detail sk-123'); });
  const last = out.at(-1)!;
  assert.equal(last.type, 'error');
  assert.ok(!JSON.stringify(last).includes('sk-123'));
});
