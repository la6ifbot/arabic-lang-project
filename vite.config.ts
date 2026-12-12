import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { deepFlag, emailSignupFlag } from './shared/flags';
import { canonicalOrigin } from './shared/site';
import { audioLookup, speech } from './shared/audio';
import { transliterate } from './shared/translit';
import type { Word, WordDetailKey } from './src/types';

/**
 * `vite preview` parity with Vercel: a file is served as is, /word/x serves dist/word/x/index.html
 * (clean URLs), and any other path gets dist/404.html with a 404 status (no SPA fallback). Every
 * response carries the headers of the vercel.json rules its path matches, so the browser tests run
 * under the same Content-Security-Policy as durar.space (and /app-check under its own).
 */
const cleanUrls = (): Plugin => ({
  name: 'durar-clean-urls',
  configurePreviewServer(server) {
    const dist = resolve(server.config.root, server.config.build.outDir);
    const isFile = (p: string) => existsSync(p) && statSync(p).isFile();
    const vercel = JSON.parse(readFileSync(resolve(server.config.root, 'vercel.json'), 'utf8')) as {
      headers: { source: string; headers: { key: string; value: string }[] }[];
    };
    // The sources are plain regular expressions (no :params), so they match as Vercel matches them.
    const rules = vercel.headers.map((h) => ({ match: new RegExp(`^${h.source}$`), headers: h.headers }));
    server.middlewares.use((req, res, next) => {
      const [path, query] = (req.url ?? '/').split(/\?(.*)/s);
      for (const rule of rules) if (rule.match.test(path)) for (const { key, value } of rule.headers) res.setHeader(key, value);
      let url: string;
      try {
        url = decodeURIComponent(path);
      } catch {
        url = path;
      }
      const file = join(dist, url);
      if (url.startsWith('/api/') || !(file + sep).startsWith(dist + sep) || isFile(file)) return next();
      if (isFile(join(file, 'index.html'))) {
        req.url = `${path.replace(/\/$/, '')}/index.html${query ? `?${query}` : ''}`;
        return next();
      }
      if (!isFile(join(dist, '404.html'))) return next();
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(readFileSync(join(dist, '404.html')));
    });
  },
});

/** The site only needs topic names; the descriptions are for topic pages (prerendered) and tools. */
const slimTopics = (): Plugin => ({
  name: 'durar-slim-topics',
  enforce: 'pre',
  load(id) {
    if (!id.replace(/\\/g, '/').endsWith('/src/data/topics.json')) return null;
    const topics = JSON.parse(readFileSync(id, 'utf8')) as { description?: unknown }[];
    return JSON.stringify(topics.map(({ description: _drop, ...t }) => t));
  },
});

/**
 * Word data in two parts, so the first-paint bundle doesn't grow with the word count:
 * `words.json?core` is every word without its examples, etymology, root and syllables (src/lib/words.ts),
 * and `words.json?details` is those fields by slug (src/lib/wordDetails.ts, imported only by lazy chunks).
 * `words.json?audio` is the audio lookup (shared/audio.ts, audioLookup), its own small chunk that loads
 * when the browser is idle (src/lib/voice.ts).
 * A plain import of words.json is the whole file, as before (tests, tools).
 */
export const DETAIL_KEYS = ['examples', 'etymology', 'root', 'rootNote', 'rootAt', 'syllables'] as const satisfies readonly WordDetailKey[];
export const splitWords = (): Plugin => ({
  name: 'durar-split-words',
  enforce: 'pre',
  load(id) {
    const [path, query = ''] = id.replace(/\\/g, '/').split('?');
    const params = new URLSearchParams(query);
    const part = params.has('core') ? false : params.has('details') || params.has('audio') ? true : null;
    if (part === null || !path.endsWith('/src/data/words.json')) return null;
    const words = JSON.parse(readFileSync(path, 'utf8')) as Word[];
    // `say` (pronunciation fixes) only shapes the audio files, so the browser never gets it.
    const pick = (w: Word) =>
      Object.fromEntries(Object.entries(w).filter(([k]) => k !== 'say' && (DETAIL_KEYS as readonly string[]).includes(k) === part));
    if (params.has('audio')) return JSON.stringify(audioLookup(words));
    const details = (w: Word) => ({ ...pick(w), examples: w.examples.map(({ say: _say, ...ex }) => ex) });
    return JSON.stringify(part ? Object.fromEntries(words.map((w) => [w.slug, details(w)])) : words.map(pick));
  },
});

/**
 * `learn.json?app`: the iPhone app's Words to learn (src/lib/learnWords.ts), each word with how to say
 * it in English letters (`tr`, shared/translit.ts) and the key of its audio (`audio`, made by
 * scripts/voice.mjs like a headword's). The owner, 9 Dec 2026: a way to pronounce each word.
 */
export const learnWords = (): Plugin => ({
  name: 'durar-learn-words',
  enforce: 'pre',
  load(id) {
    const [path, query = ''] = id.replace(/\\/g, '/').split('?');
    if (query !== 'app' || !path.endsWith('/src/data/learn.json')) return null;
    const lists = JSON.parse(readFileSync(path, 'utf8')) as Record<string, { ar: string }[]>;
    const say = (g: { ar: string }) => ({ ...g, tr: transliterate(g.ar), audio: speech({ ar: g.ar }).key });
    return JSON.stringify(Object.fromEntries(Object.entries(lists).map(([slug, list]) => [slug, list.map(say)])));
  },
});
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss(), cleanUrls(), slimTopics(), splitWords(), learnWords()],
  define: {
    __EMAIL_SIGNUP__: JSON.stringify(emailSignupFlag(process.env)),
    __DEEP__: JSON.stringify(deepFlag(process.env)),
    __SITE_ORIGIN__: JSON.stringify(canonicalOrigin(process.env)),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
  },
});
