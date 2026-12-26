import { ModelError, type AssistantMessage, type CallModel } from './agent.ts';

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

/**
 * Calls the model for one run. If an account refuses or keeps failing, the rest of the run uses the next one.
 * If the backup fails too, the first account gets one more chance. It may only have been busy, so its error is the one to show.
 */
export function openRouter(signal?: AbortSignal): CallModel {
  const set = providers();
  let [account, ...spare] = set.length > 1 ? [...set, set[0]!] : set;
  return async (messages, tools) => {
    for (;;) {
      try { return await ask(account!, signal)(messages, tools); } catch (e) {
        const next = spare.shift();
        if (!next || signal?.aborted) throw e;
        console.error(`[agent] ${account!.name} failed, so ${next.name} takes over:`, e instanceof Error ? e.message : e);
        account = next;
      }
    }
  };
}

/** Room for the answer, in tokens. An account with little credit refuses the long one, and the short one still holds a letter. */
const LONG = 4000, SHORT = 1500;

function ask({ name, url, key, model }: Provider, signal?: AbortSignal): CallModel {
  return async (messages, tools) => {
    const [system, ...rest] = messages;
    let room = Number(process.env.MAX_TOKENS) || LONG;
    // The reasoning and cache settings are OpenRouter's own.
    const body = () => JSON.stringify({
      model, max_tokens: room, tools,
      ...(name === 'openrouter'
        ? { reasoning: { effort: 'low' }, messages: [{ role: 'system', content: [{ type: 'text', text: system!.content, cache_control: { type: 'ephemeral' } }] }, ...rest] }
        : { messages }),
    });
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(90_000);
      const res = await fetch(url, {
        method: 'POST', body: body(), signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      }).catch(e => { if (attempt < 2 && !signal?.aborted && !timeout.aborted) return null; throw e; });
      if (!res) { await new Promise(r => setTimeout(r, 800 * 2 ** attempt)); continue; }
      const json = await res.json().catch(() => null) as { choices?: { message: AssistantMessage }[]; error?: { message: string }; usage?: { cost?: number } } | null;
      const message = json?.choices?.[0]?.message;
      if (res.ok && message) { usage.calls++; usage.cost += json?.usage?.cost ?? 0; return message; }
      if (res.status === 402 && room > SHORT) { room = SHORT; continue; }
      if (attempt < 2 && (res.status === 429 || res.status >= 500 || res.ok)) { await new Promise(r => setTimeout(r, 800 * 2 ** attempt)); continue; }
      throw new ModelError(res.status, json?.error?.message ?? 'no reply');
    }
  };
}
