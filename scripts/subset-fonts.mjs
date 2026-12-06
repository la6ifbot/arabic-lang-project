// Cuts Noto Naskh Arabic (the card font) down to the basic Arabic block, about half its size.
// The 3D cards wait for this font before they draw, so on a phone it's on the critical path.
//
//   npm run fonts:subset
//
// Run it after updating @fontsource/noto-naskh-arabic, then commit src/assets/fonts/. What's kept
// (KEEP, in scripts/font-ranges.mjs) covers every base letter, mark, digit and punctuation mark of
// Arabic, so new words and whatever people type into search are covered too;
// tests/unit/fonts.test.ts checks every Arabic character the site uses is inside it. Only Noto is cut: its licence (OFL) has no Reserved Font
// Name, so a trimmed copy may keep its name. (IBM Plex reserves "Plex", so it stays as it is.)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { KEEP } from './font-ranges.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FROM = join(ROOT, 'node_modules/@fontsource/noto-naskh-arabic/files');
const TO = join(ROOT, 'src/assets/fonts');

const text = KEEP.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i))).join('');

mkdirSync(TO, { recursive: true });
for (const weight of [400, 600]) {
  const name = `noto-naskh-arabic-arabic-${weight}-normal.woff2`;
  const source = readFileSync(join(FROM, name));
  const cut = await subsetFont(source, text, { targetFormat: 'woff2' });
  writeFileSync(join(TO, name), cut);
  console.log(`${name}: ${(source.length / 1024).toFixed(1)} KB → ${(cut.length / 1024).toFixed(1)} KB`);
}
