import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { runAgent } from '../server/agent.ts';
import { hasKey, modelName, openRouter } from '../server/model.ts';
import { emptyCase, type AgentEvent } from '../shared/types.ts';

// The keys on this computer must not change what is tested here. No request leaves it: fetch is replaced in every test.
delete process.env.ADAPTION_API_KEY;
delete process.env.OPENROUTER_API_KEY;
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
const reply = (status: number, body: unknown, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const ok = () => reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] });
async function errorFrom(status: number) {
  globalThis.fetch = async () => reply(status, { error: { message: 'private account detail' } });
  const events: AgentEvent[] = [];
  await runAgent({ state: emptyCase(), docs: [], newDocIds: [], today: '2026-12-26', request: 'Help', language: 'English' }, openRouter(), e => events.push(e));
  const last = events.at(-1)!;
  assert.equal(last.type, 'error');
  return last.type === 'error' ? last.message : '';
}

for (const status of [401, 402, 403]) test(`says live runs are paused when the AI account refuses (${status})`, async () => {
  const message = await errorFrom(status);
  assert.match(message, /paused/);
  assert.match(message, new RegExp(`code ${status}`));
  assert.doesNotMatch(message, /private/);
});
test('tries again when the network drops', async () => {
  let calls = 0;
  globalThis.fetch = async () => { if (++calls === 1) throw new TypeError('fetch failed'); return reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] }); };
  assert.equal((await openRouter()([{ role: 'system', content: 'x' }], [] as never)).content, 'ok');
  assert.equal(calls, 2);
});
test('asks for a shorter answer when the account has no credit for a long one', async () => {
  const asked: number[] = [];
  globalThis.fetch = async (_, init) => {
    const { max_tokens } = JSON.parse(String(init!.body)); asked.push(max_tokens);
    return max_tokens > 1500 ? reply(402, { error: { message: 'This request would exceed your available credits' } }) : reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] });
  };
  assert.equal((await openRouter()([{ role: 'system', content: 'x' }], [] as never)).content, 'ok');
  assert.deepEqual(asked, [4000, 1500]);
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
test('switches to the second AI account when the first one fails, and stays there', async () => {
  const old = { ...process.env }, asked: string[] = [];
  Object.assign(process.env, { ADAPTION_API_KEY: 'a-key', OPENROUTER_API_KEY: 'o-key' });
  globalThis.fetch = async (u, init) => {
    asked.push(`${new URL(String(u)).hostname} ${new Headers(init!.headers).get('authorization')}`);
    return asked.length === 1 ? reply(401, { error: { message: 'Invalid or revoked API key' } }) : reply(200, { choices: [{ message: { role: 'assistant', content: 'ok' } }] });
  };
  try {
    const call = openRouter();
    for (let turn = 0; turn < 2; turn++) assert.equal((await call([{ role: 'system', content: 'x' }], [] as never)).content, 'ok');
  } finally { process.env = old; }
  assert.deepEqual(asked, ['api.prod.adaptionlabs.ai Bearer a-key', 'openrouter.ai Bearer o-key', 'openrouter.ai Bearer o-key']);
});
/** Runs with both accounts set. OpenRouter has no credit; Adaption answers with the given codes, one per request. */
async function withEmptyBackup(codes: number[], use: () => Promise<string>) {
  const old = { ...process.env }, asked: string[] = [];
  Object.assign(process.env, { ADAPTION_API_KEY: 'a-key', OPENROUTER_API_KEY: 'o-key' });
  globalThis.fetch = async u => {
    const host = new URL(String(u)).hostname; asked.push(host);
    const code = host === 'openrouter.ai' ? 402 : codes.shift()!;
    return reply(code, code === 200 ? { choices: [{ message: { role: 'assistant', content: 'ok' } }] } : { error: { message: 'no' } });
  };
  try { return { said: await use(), asked }; } finally { process.env = old; }
}
test('goes back to the first account when the backup has no credit', async () => {
  const { said, asked } = await withEmptyBackup([408, 200], async () => (await openRouter()([{ role: 'system', content: 'x' }], [] as never)).content!);
  assert.equal(said, 'ok');
  assert.deepEqual([asked[0], asked.at(-1)], ['api.prod.adaptionlabs.ai', 'api.prod.adaptionlabs.ai']);
});
test('a backup without credit does not make a short failure look like a pause', async () => {
  const { said } = await withEmptyBackup([408, 408], async () => {
    const events: AgentEvent[] = [];
    await runAgent({ state: emptyCase(), docs: [], newDocIds: [], today: '2026-12-26', request: 'Help', language: 'English' }, openRouter(), e => events.push(e));
    const last = events.at(-1)!; return last.type === 'error' ? last.message : last.type;
  });
  assert.match(said, /code 408.*Try again/);
});
test('a run survives a refused conversation while the backup has no credit', async () => {
  const old = { ...process.env }, asked: string[] = [], events: AgentEvent[] = [];
  Object.assign(process.env, { ADAPTION_API_KEY: 'a-key', OPENROUTER_API_KEY: 'o-key' });
  const bye = { id: 'b', type: 'function', function: { name: 'tell_family', arguments: JSON.stringify({ headline: 'Done', body: 'I read your note.', nextStep: 'Add the passbook.' }) } };
  globalThis.fetch = async u => {
    const host = new URL(String(u)).hostname; asked.push(host);
    if (host === 'openrouter.ai') return reply(402, { error: { message: 'no credit' } });
    return asked.filter(h => h !== 'openrouter.ai').length < 3 ? reply(400, { error: { message: 'bad request' } }) : reply(200, { choices: [{ message: { role: 'assistant', content: null, tool_calls: [bye] } }] });
  };
  try { await runAgent({ state: emptyCase(), docs: [], newDocIds: [], today: '2026-12-26', request: 'Help', language: 'English' }, openRouter(), e => events.push(e)); } finally { process.env = old; }
  assert.equal(events.at(-1)!.type, 'done');
});

/** Skips every wait, and adds up how many seconds they would have taken. */
async function skipWaits<T>(use: () => Promise<T>) {
  const real = globalThis.setTimeout, waits: number[] = [];
  globalThis.setTimeout = ((f: () => void, ms: number) => { waits.push(ms / 1000); return real(f, 0); }) as never;
  try { return { said: await use(), waits, total: waits.reduce((a, b) => a + b, 0) }; } finally { globalThis.setTimeout = real; }
}
const say = async (onBusy?: () => void) => (await openRouter(undefined, onBusy)([{ role: 'system', content: 'x' }], [] as never)).content;
test('waits as long as a busy AI service asks, and tells the page', async () => {
  let calls = 0, busy = 0;
  globalThis.fetch = async () => ++calls === 1 ? reply(429, { error: { message: 'slow down' } }, { 'Retry-After': '7' }) : ok();
  const { said, waits } = await skipWaits(() => say(() => { busy++; }));
  assert.equal(said, 'ok');
  assert.equal(waits.length, 1);
  assert.ok(waits[0]! >= 7 && waits[0]! <= 8, String(waits));
  assert.equal(busy, 1);
});
test('reads a waiting time given as a date', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls === 1 ? reply(429, {}, { 'Retry-After': new Date(Date.now() + 10_000).toUTCString() }) : ok();
  const { said, total } = await skipWaits(() => say());
  assert.equal(said, 'ok');
  assert.ok(total >= 8 && total <= 11, String(total));
});
test('waits for a busy AI service for up to a minute, then says it is busy', async () => {
  const { said, total } = await skipWaits(() => errorFrom(429));
  assert.ok(total >= 30 && total <= 60, String(total));
  assert.match(said, /busy right now \(code 429\).*still here.*Wait a minute/);
});
test('one run waits a minute in all, not a minute for each answer', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls % 2 ? reply(429, {}, { 'Retry-After': '18' }) : ok();
  const { total } = await skipWaits(async () => { const call = openRouter(); for (let i = 0; i < 4; i++) await call([{ role: 'system', content: 'x' }], [] as never).catch(() => null); });
  assert.ok(total >= 50 && total <= 60, String(total));
});
test('does not make a visitor wait for an hour', async () => {
  globalThis.fetch = async () => reply(429, {}, { 'Retry-After': '3600' });
  const { said, total } = await skipWaits(() => say().catch(e => `code ${e.status}`));
  assert.equal(said, 'code 429');
  assert.equal(total, 0);
});
test('a busy first account is waited for only when the backup can’t take over', async () => {
  const run = async (backup: number) => {
    const old = { ...process.env }, asked: string[] = [];
    Object.assign(process.env, { ADAPTION_API_KEY: 'a-key', OPENROUTER_API_KEY: 'o-key' });
    globalThis.fetch = async u => {
      const host = new URL(String(u)).hostname; asked.push(host);
      if (host === 'openrouter.ai') return backup === 200 ? ok() : reply(backup, {});
      return asked.filter(h => h !== 'openrouter.ai').length < 3 ? reply(429, {}, { 'Retry-After': '12' }) : ok();
    };
    try { return { ...await skipWaits(() => say()), last: asked.at(-1) }; } finally { process.env = old; }
  };
  const quick = await run(200), slow = await run(402);
  assert.deepEqual([quick.said, quick.total, quick.last], ['ok', 0, 'openrouter.ai']);
  assert.deepEqual([slow.said, slow.last], ['ok', 'api.prod.adaptionlabs.ai']);
  assert.ok(slow.total >= 12 && slow.total <= 13, String(slow.total));
});
test('stops waiting when the visitor leaves', async () => {
  let calls = 0;
  const gone = new AbortController();
  globalThis.fetch = async (_, init) => { calls++; if (init!.signal!.aborted) throw init!.signal!.reason; return reply(429, {}, { 'Retry-After': '50' }); };
  const started = Date.now(), run = openRouter(gone.signal)([{ role: 'system', content: 'x' }], [] as never);
  setTimeout(() => gone.abort(), 20);
  await assert.rejects(run);
  assert.ok(Date.now() - started < 2_000);
  assert.ok(calls <= 2);
});
test('does not hammer a busy service that names no real waiting time', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return reply(429, {}, { 'Retry-After': '0' }); };
  const { said } = await skipWaits(() => say().catch(e => `code ${e.status}`));
  assert.equal(said, 'code 429');
  assert.ok(calls >= 4 && calls <= 10, `${calls} calls`);
});
test('a busy service that names a long time is tried again sooner', async () => {
  let calls = 0;
  globalThis.fetch = async () => ++calls < 4 ? reply(429, {}, { 'Retry-After': '60' }) : ok();
  const { said, total } = await skipWaits(() => say());
  assert.equal(said, 'ok');
  assert.ok(total > 5 && total < 15, String(total));
});
test('a reply from the backup goes back to the first account without fields it does not list', async () => {
  const old = { ...process.env }, sent: { host: string; body: any }[] = [];
  Object.assign(process.env, { ADAPTION_API_KEY: 'a-key', OPENROUTER_API_KEY: 'o-key' });
  const tool_calls = [{ index: 0, id: 'c1', type: 'function', function: { name: 'check_clock', arguments: '{}' } }];
  const fromBackup = { role: 'assistant', content: null, refusal: null, reasoning: 'Let me look.', reasoning_details: [{ type: 'reasoning.text', text: 'Let me look.' }], tool_calls };
  globalThis.fetch = async (u, init) => {
    const host = new URL(String(u)).hostname, body = JSON.parse(String(init!.body)); sent.push({ host, body });
    const second = body.messages.length > 2;
    if (host === 'openrouter.ai') return second ? reply(402, {}) : reply(200, { choices: [{ message: fromBackup }] });
    return second ? ok() : reply(429, {}, { 'Retry-After': '9' });
  };
  try {
    const call = openRouter(), messages: any[] = [{ role: 'system', content: 'x' }, { role: 'user', content: 'y' }];
    messages.push(await call(messages, [] as never), { role: 'tool', tool_call_id: 'c1', content: '{}' });
    assert.equal((await call(messages, [] as never)).content, 'ok');
  } finally { process.env = old; }
  assert.equal(sent.at(-1)!.host, 'api.prod.adaptionlabs.ai');
  assert.deepEqual(sent.at(-1)!.body.messages[2], { role: 'assistant', content: null, reasoning: 'Let me look.', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'check_clock', arguments: '{}' } }] });
});
