import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Loads the main font early so the headline does not jump when it arrives. */
const preloadFont: Plugin = {
  name: 'preload-font', apply: 'build',
  transformIndexHtml: { order: 'post', handler: (_html, ctx) => Object.keys(ctx.bundle ?? {}).filter(f => /anek-latin-latin-standard.*woff2$/.test(f))
    .map(f => ({ tag: 'link', injectTo: 'head-prepend' as const, attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' } })) },
};
export default defineConfig({ plugins: [react(), preloadFont], server: { proxy: { '/api': 'http://localhost:8787' } } });
