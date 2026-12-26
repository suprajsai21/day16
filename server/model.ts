import { ModelError, type AssistantMessage, type CallModel, type ChatMessage } from './agent.ts';

/** The AI accounts that have a key, in the order they are tried: Adaption, then OpenRouter as the backup. */
function providers() {
  const router = { name: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', key: process.env.OPENROUTER_API_KEY?.trim(), model: process.env.MODEL || 'anthropic/claude-haiku-5.5' };
  const adaption = { name: 'adaption', url: 'https://api.prod.adaptionlabs.ai/api/v1/chat/completions', key: process.env.ADAPTION_API_KEY?.trim(), model: 'gemma-4-31b-it' };
  const set = [adaption, router].filter(p => p.key);
  return set.length ? set : [router];
}
type Provider = ReturnType<typeof providers>[number];
export const modelName = () => providers()[0]!.model;
export const hasKey = () => Boolean(providers()[0]!.key);
export const usage = { calls: 0, cost: 0 };

/** How long one run may wait for a busy AI service, in all. A service that names more than five minutes is not waited for. */
const PATIENCE = 60_000, TOO_LONG = 300_000;
/** The waiting time a busy service asks for, with half a second to spare, or null if it names none. */
function askedWait(res: Response): number | null {
  const said = res.headers.get('retry-after') ?? '', ms = /^[\d.]+$/.test(said) ? Number(said) * 1000 : Date.parse(said) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) + 500 : null;
}
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>(done => {
  if (signal?.aborted) return done();
  const end = () => { clearTimeout(timer); signal?.removeEventListener('abort', end); done(); };
  const timer = setTimeout(end, ms);
  signal?.addEventListener('abort', end);
});

/**
 * Calls the model for one run. If an account refuses or keeps failing, the rest of the run uses the next one.
 * If the backup fails too, the first account gets one more chance. It may only have been busy, so then the run waits for it.
 */
export function openRouter(signal?: AbortSignal, onBusy = () => {}): CallModel {
  const set = providers();
  let [account, ...spare] = set.length > 1 ? [...set, set[0]!] : set, patience = PATIENCE;
  const wait: Wait = async ms => {
    if (spare.length || ms > patience) return false;
    patience -= ms;
    onBusy();
    await pause(ms, signal);
    return true;
  };
  return async (messages, tools) => {
    for (;;) {
      try { return await ask(account!, wait, signal)(messages, tools); } catch (e) {
        const next = spare.shift();
        if (!next || signal?.aborted) throw e;
        console.error(`[agent] ${account!.name} failed, so ${next.name} takes over:`, e instanceof Error ? e.message : e);
        account = next;
      }
    }
  };
}

/** Adaption refuses fields it does not list. A reply that came from the other account has some. */
function onlyListed(m: ChatMessage): ChatMessage {
  if (m.role !== 'assistant') return m;
  const { content, reasoning, reasoning_content, tool_calls } = m;
  return {
    role: 'assistant', content, ...(reasoning ? { reasoning } : {}), ...(reasoning_content ? { reasoning_content } : {}),
    ...(tool_calls?.length ? { tool_calls: tool_calls.map(({ id, function: f }) => ({ id, type: 'function' as const, function: { name: f.name, arguments: f.arguments } })) } : {}),
  };
}

/** Room for the answer, in tokens. An account with little credit refuses the long one, and the short one still holds a letter. */
const LONG = 4000, SHORT = 1500;
/** Waits for a busy service. False if another account can take over, or the run has waited long enough. */
type Wait = (ms: number) => Promise<boolean>;

function ask({ name, url, key, model }: Provider, wait: Wait, signal?: AbortSignal): CallModel {
  return async (messages, tools) => {
    const [system, ...rest] = messages;
    let room = Number(process.env.MAX_TOKENS) || LONG;
    // The reasoning and cache settings are OpenRouter's own.
    const body = () => JSON.stringify({
      model, max_tokens: room, tools,
      ...(name === 'openrouter'
        ? { reasoning: { effort: 'low' }, messages: [{ role: 'system', content: [{ type: 'text', text: system!.content, cache_control: { type: 'ephemeral' } }] }, ...rest] }
        : { messages: messages.map(onlyListed) }),
    });
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(90_000);
      const res = await fetch(url, {
        method: 'POST', body: body(), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      }).catch(e => { if (attempt < 2 && !signal?.aborted && !timeout.aborted) return null; throw e; });
      if (!res) { await pause(800 * 2 ** attempt, signal); continue; }
      const json = await res.json().catch(() => null) as { choices?: { message: AssistantMessage }[]; error?: { message: string }; usage?: { cost?: number } } | null;
      const message = json?.choices?.[0]?.message;
      if (res.ok && message) { usage.calls++; usage.cost += json?.usage?.cost ?? 0; return message; }
      if (res.status === 402 && room > SHORT) { room = SHORT; continue; }
      if (res.status === 429 || res.status >= 500 || res.ok) {
        const asked = askedWait(res);
        if (asked === null && attempt < 2) { await pause(800 * 2 ** attempt, signal); continue; }
        console.error(`[agent] ${name} is busy (${res.status})${asked === null ? '' : ` and asks for ${Math.round(asked / 1000)} s`}`);
        // Longer each time, so the service is not asked over and over. One that names a full minute often answers sooner, so that is tried in shorter steps.
        const step = Math.min(20_000, 1250 * 2 ** attempt), ms = asked !== null && asked <= 21_000 ? Math.max(asked, step) : step;
        if ((asked ?? 0) < TOO_LONG && await wait(ms)) continue;
      }
      throw new ModelError(res.status, json?.error?.message ?? 'no reply');
    }
  };
}
