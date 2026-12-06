// A Markdown table of the Lighthouse CI runs (median per page), for the job summary. Reads the reports
// in .lighthouseci/ but publishes only scores and timings: the reports themselves carry the request
// headers, including the Vercel bypass secret, so they never leave the runner.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = '.lighthouseci';
const runs = readdirSync(dir)
  .filter((f) => /^lhr-.*\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
const byPage = new Map();
for (const r of runs) {
  // The page asked for (the home page soon shows the day's word in the address bar).
  const path = new URL(r.requestedUrl || r.finalDisplayedUrl).pathname;
  if (!byPage.has(path)) byPage.set(path, []);
  byPage.get(path).push(r);
}
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const score = (r, c) => Math.round((r.categories[c]?.score ?? 0) * 100);
const num = (r, a) => r.audits[a]?.numericValue ?? NaN;

const lines = [
  '| Page (phone) | Performance | LCP | TBT | CLS | Accessibility | SEO | Downloaded |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
];
for (const [path, rs] of byPage) {
  lines.push(
    `| \`${path}\` | ${median(rs.map((r) => score(r, 'performance')))} | ${(median(rs.map((r) => num(r, 'largest-contentful-paint'))) / 1000).toFixed(2)} s` +
      ` | ${Math.round(median(rs.map((r) => num(r, 'total-blocking-time'))))} ms | ${median(rs.map((r) => num(r, 'cumulative-layout-shift'))).toFixed(3)}` +
      ` | ${median(rs.map((r) => score(r, 'accessibility')))} | ${median(rs.map((r) => score(r, 'seo')))}` +
      ` | ${Math.round(median(rs.map((r) => num(r, 'total-byte-weight'))) / 1000)} kB |`,
  );
}
lines.push('', `${runs.length} runs, median shown. No GPU on the runner, so this is the text-only fallback (as in PageSpeed Insights).`);
console.log(lines.join('\n'));
