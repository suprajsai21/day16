import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { runAgent } from '../server/agent.ts';
import { hasKey, modelName, openRouter } from '../server/model.ts';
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

async function sentWith(env: Record<string, string | undefined>) {
  const old = { ...process.env };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  let url = '', auth = '', body: any;
  globalThis.fetch = async (u, init) => { url = String(u); auth = new Headers(init!.headers).get('authorization')!; body = JSON.parse(String(init!.body)); return reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] }); };
  try { await openRouter()([{ role: 'system', content: 'rules' }], [] as never); return { url, auth, body, live: hasKey(), model: modelName() }; } finally { process.env = old; }
}
test('uses Adaption and its Gemma model when an Adaption key is set', async () => {
  const s = await sentWith({ ADAPTION_API_KEY: ' a-key\n', OPENROUTER_API_KEY: 'o-key', MODEL: 'anthropic/claude-haiku-5.5' });
  assert.equal(s.url, 'https://api.prod.adaptionlabs.ai/api/v1/chat/completions');
  assert.equal(s.auth, 'Bearer a-key');
  assert.equal(s.body.model, 'gemma-4-31b-it');
  assert.equal(s.body.reasoning, undefined);
  assert.deepEqual(s.body.messages[0], { role: 'system', content: 'rules' });
  assert.equal(s.live, true); assert.equal(s.model, 'gemma-4-31b-it');
});
test('uses OpenRouter when there is no Adaption key', async () => {
  const s = await sentWith({ ADAPTION_API_KEY: undefined, OPENROUTER_API_KEY: 'o-key', MODEL: undefined });
  assert.equal(s.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.equal(s.auth, 'Bearer o-key');
  assert.equal(s.body.model, 'anthropic/claude-haiku-5.5');
});
