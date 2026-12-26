/** Starts the built app from any folder. --no-key shows what visitors see when live runs are off. */
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (process.argv.includes('--no-key')) { delete process.env.OPENROUTER_API_KEY; delete process.env.ADAPTION_API_KEY; process.env.PORT = '8788'; }
await import('../server/index.ts');

