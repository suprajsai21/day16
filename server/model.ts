import { ModelError, type AssistantMessage, type CallModel } from './agent.ts';

/** An Adaption key wins over an OpenRouter one, so the owner can switch by adding a single setting. */
function provider() {
  const adaption = process.env.ADAPTION_API_KEY?.trim();
  if (adaption) return { name: 'adaption', url: 'https://api.prod.adaptionlabs.ai/api/v1/chat/completions', key: adaption, model: 'gemma-4-31b-it' };
  return { name: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', key: process.env.OPENROUTER_API_KEY?.trim(), model: process.env.MODEL || 'anthropic/claude-haiku-5.5' };
}
export const modelName = () => provider().model;
export const hasKey = () => Boolean(provider().key);
export const usage = { calls: 0, cost: 0 };

export function openRouter(signal?: AbortSignal): CallModel {
  return async (messages, tools) => {
    const [system, ...rest] = messages;
    const { name, url, key, model } = provider();
    // The reasoning and cache settings are OpenRouter's own.
    const body = JSON.stringify({
      model, max_tokens: Number(process.env.MAX_TOKENS) || 4000, tools,
      ...(name === 'openrouter'
        ? { reasoning: { effort: 'low' }, messages: [{ role: 'system', content: [{ type: 'text', text: system!.content, cache_control: { type: 'ephemeral' } }] }, ...rest] }
        : { messages }),
    });
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(90_000);
      const res = await fetch(url, {
        method: 'POST', body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      }).catch(e => { if (attempt < 2 && !signal?.aborted && !timeout.aborted) return null; throw e; });
      if (!res) { await new Promise(r => setTimeout(r, 800 * 2 ** attempt)); continue; }
      const json = await res.json().catch(() => null) as { choices?: { message: AssistantMessage }[]; error?: { message: string }; usage?: { cost?: number } } | null;
      const message = json?.choices?.[0]?.message;
      if (res.ok && message) { usage.calls++; usage.cost += json?.usage?.cost ?? 0; return message; }
      if (attempt < 2 && (res.status === 429 || res.status >= 500 || res.ok)) { await new Promise(r => setTimeout(r, 800 * 2 ** attempt)); continue; }
      throw new ModelError(res.status, json?.error?.message ?? 'no reply');
    }
  };
}
