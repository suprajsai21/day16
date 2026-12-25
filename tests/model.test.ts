import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { runAgent } from '../server/agent.ts';
import { openRouter } from '../server/model.ts';
import { emptyCase, type AgentEvent } from '../shared/types.ts';

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
async function errorFrom(status: number) {
  globalThis.fetch = async () => reply(status, { error: { message: 'private account detail' } });
  const events: AgentEvent[] = [];
  await runAgent({ state: emptyCase(), docs: [], newDocIds: [], today: '2026-12-26', request: 'Help', language: 'English' }, openRouter(), e => events.push(e));
  const last = events.at(-1)!;
  assert.equal(last.type, 'error');
  return last.type === 'error' ? last.message : '';
}

for (const status of [402, 403]) test(`says live runs are paused when the AI account refuses (${status})`, async () => {
  const message = await errorFrom(status);
  assert.match(message, /paused/);
  assert.match(message, new RegExp(`code ${status}`));
  assert.doesNotMatch(message, /private/);
});
test('names the code for a rejected key', async () => { assert.match(await errorFrom(401), /code 401/); });
test('tries again when the network drops', async () => {
  let calls = 0;
  globalThis.fetch = async () => { if (++calls === 1) throw new TypeError('fetch failed'); return reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] }); };
  assert.equal((await openRouter()([{ role: 'system', content: 'x' }], [] as never)).content, 'ok');
  assert.equal(calls, 2);
});
test('does not try again after the visitor leaves', async () => {
  let calls = 0;
  const gone = AbortSignal.abort();
  globalThis.fetch = async () => { calls++; throw gone.reason; };
  await assert.rejects(openRouter(gone)([{ role: 'system', content: 'x' }], [] as never));
  assert.equal(calls, 1);
});
