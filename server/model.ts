import { ModelError, type AssistantMessage, type CallModel } from './agent.ts';

export const MODEL = process.env.MODEL || 'anthropic/claude-haiku-5.5';
export const hasKey = () => Boolean(process.env.OPENROUTER_API_KEY);
export const usage = { calls: 0, cost: 0 };

export function openRouter(signal?: AbortSignal): CallModel {
  return async (messages, tools) => {
    const [system, ...rest] = messages;
    const body = JSON.stringify({
      model: MODEL, max_tokens: Number(process.env.MAX_TOKENS) || 4000, reasoning: { effort: 'low' }, tools,
      messages: [{ role: 'system', content: [{ type: 'text', text: system!.content, cache_control: { type: 'ephemeral' } }] }, ...rest],
    });
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(90_000);
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST', body, signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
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
