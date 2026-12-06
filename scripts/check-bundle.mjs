// After `npm run build`, the size budgets (Phase 0.9, decision 17; the Lighthouse half runs on Vercel
// deploys, .github/workflows/lighthouse.yml). Prints the sizes either way.
//  - The JavaScript a first visit downloads before any lazy chunk (dist/index.html's entry script and
//    its modulepreloads) stays within budget, and never carries the word details (examples,
//    etymologies), which load on demand from src/lib/wordDetails.ts.
//  - The 3D scene's chunk (three.js and the sea) stays within budget.
//  - The fonts the site's CSS can load stay within budget.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** gzip kB. 120.9 with 300 words before the split (Phase 0.7); raise it on purpose, never to fit. */
const BUDGET_GZ_KB = 120;
/** gzip kB of the 3D scene chunk. 260.8 in Phase 0.9; raise it on purpose, never to fit. */
const BUDGET_3D_GZ_KB = 270;
/** kB of all the fonts in the site's CSS. 312 in Phase 0.9 after trimming Noto Naskh Arabic; raise on purpose. */
const BUDGET_FONTS_KB = 320;

const dist = join(import.meta.dirname, '..', 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const firstPaint = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
if (!firstPaint.length) throw new Error('No entry script in dist/index.html: run `npm run build` first.');

const kB = (n) => (n / 1000).toFixed(1);
const gz = (b) => gzipSync(b, { level: 9 }).length;
const words = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'src/data/words.json'), 'utf8'));
// English example sentences that survive minification as they are (plain ASCII, no quotes or escapes).
const probes = words.flatMap((w) => w.examples.map((e) => e.en)).filter((s) => /^[A-Za-z ,.]{20,}$/.test(s));

let raw = 0;
let zipped = 0;
const leaks = [];
for (const f of firstPaint) {
  const b = readFileSync(join(dist, f));
  raw += b.length;
  zipped += gz(b);
  console.log(`first paint  ${f}  ${kB(b.length)} kB, ${kB(gz(b))} kB gzip`);
  const text = b.toString('utf8');
  if (probes.some((p) => text.includes(p))) leaks.push(f);
}
for (const f of readdirSync(join(dist, 'assets')).filter((f) => f.startsWith('wordDetails-') && f.endsWith('.js'))) {
  const b = readFileSync(join(dist, 'assets', f));
  console.log(`on demand    assets/${f}  ${kB(b.length)} kB, ${kB(gz(b))} kB gzip (${words.length} words' details)`);
}
console.log(`first-paint JS: ${kB(raw)} kB, ${kB(zipped)} kB gzip (budget ${BUDGET_GZ_KB} kB gzip)`);

const scene = readdirSync(join(dist, 'assets')).filter((f) => /^Experience-.*\.js$/.test(f));
const sceneGz = scene.reduce((n, f) => n + gz(readFileSync(join(dist, 'assets', f))), 0);
console.log(`3D scene JS: ${scene.join(', ') || 'not found'}, ${kB(sceneGz)} kB gzip (budget ${BUDGET_3D_GZ_KB} kB gzip)`);

const css = [...html.matchAll(/<link\b[^>]*?href="\/(assets\/[^"]+\.css)"/g)].map((m) => readFileSync(join(dist, m[1]), 'utf8')).join('\n');
const fonts = [...new Set([...css.matchAll(/url\(["']?\/(assets\/[^"')]+\.woff2)/g)].map((m) => m[1]))];
const fontBytes = fonts.reduce((n, f) => n + readFileSync(join(dist, f)).length, 0);
console.log(`fonts: ${fonts.length} files, ${kB(fontBytes)} kB (budget ${BUDGET_FONTS_KB} kB)`);

let failed = false;
if (leaks.length) {
  failed = true;
  console.error(`Word examples are in the first-paint JS (${leaks.join(', ')}). Import word details only through src/lib/wordDetails.ts.`);
}
if (zipped / 1000 > BUDGET_GZ_KB) {
  failed = true;
  console.error(`First-paint JS is over budget: move new code behind import(), or raise BUDGET_GZ_KB in scripts/check-bundle.mjs on purpose.`);
}
if (!scene.length || sceneGz / 1000 > BUDGET_3D_GZ_KB) {
  failed = true;
  console.error(scene.length ? 'The 3D scene JS is over budget: raise BUDGET_3D_GZ_KB in scripts/check-bundle.mjs only on purpose.' : 'No Experience-*.js chunk: update the 3D check in scripts/check-bundle.mjs.');
}
if (!fonts.length || fontBytes / 1000 > BUDGET_FONTS_KB) {
  failed = true;
  console.error(fonts.length ? 'Fonts are over budget: trim them (scripts/subset-fonts.mjs), or raise BUDGET_FONTS_KB on purpose.' : 'No fonts found in the CSS: update the font check in scripts/check-bundle.mjs.');
}
if (!probes.length) {
  failed = true;
  console.error('No example sentence to look for: update the probe filter in scripts/check-bundle.mjs.');
}
process.exit(failed ? 1 : 0);
