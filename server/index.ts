import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { streamSSE } from 'hono/streaming';
import type { AgentEvent, RunRequest } from '../shared/types.ts';
import { runAgent } from './agent.ts';
import { checkRequest, clientIp, makeLimiter } from './limits.ts';
import { hasKey, modelName, openRouter } from './model.ts';

const app = new Hono();
const limit = makeLimiter(Number(process.env.RUNS_PER_HOUR_PER_IP) || 20, Number(process.env.RUNS_PER_DAY) || 300);

app.use(secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'self'"], imgSrc: ["'self'", 'data:', 'blob:'], styleSrc: ["'self'", "'unsafe-inline'"], fontSrc: ["'self'", 'data:'] } }));
app.use('/assets/*', compress(), async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable'); });
app.use('/recordings/*', compress());
app.get('/api/health', c => c.json({ live: hasKey(), model: modelName() }));

app.post('/api/run', bodyLimit({ maxSize: 8 * 1024 * 1024, onError: c => c.json({ error: 'Those photos are too large together. Remove one and try again.' }, 413) }), async c => {
  if (!hasKey()) return c.json({ error: 'Live runs are off because no AI key is set.' }, 503);
  const body = await c.req.json<RunRequest>().catch(() => null);
  const bad = checkRequest(body);
  if (bad) return c.json({ error: bad }, 400);
  const ip = clientIp(name => c.req.header(name), getConnInfo(c).remote.address, process.env.CLIENT_IP_HEADER);
  const over = limit(ip);
  if (over) return c.json({ error: over }, 429);

  c.header('X-Accel-Buffering', 'no');
  return streamSSE(c, async stream => {
    const stop = new AbortController();
    stream.onAbort(() => stop.abort());
    let queue = Promise.resolve();
    const send = (e: AgentEvent) => { queue = queue.then(() => stream.writeSSE({ data: JSON.stringify(e) })); };
    await runAgent(body!, openRouter(stop.signal, () => send({ type: 'busy' })), send);
    await queue;
  });
});

// Without this, a returning visitor can be shown an old saved page after an update.
app.use('/*', async (c, next) => { await next(); if (c.res.headers.get('content-type')?.startsWith('text/html')) c.header('Cache-Control', 'no-cache'); });
app.use('/*', serveStatic({ root: './dist' }));
app.get('*', c => { try { return c.html(readFileSync('./dist/index.html', 'utf8')); } catch { return c.text('Run "npm run build" first.', 500); } });

const port = Number(process.env.PORT) || 8787;
serve({ fetch: app.fetch, port }, () => console.log(`Day 16 on http://localhost:${port} (${hasKey() ? `live, ${modelName()}` : 'recorded runs only, no key set'})`));
