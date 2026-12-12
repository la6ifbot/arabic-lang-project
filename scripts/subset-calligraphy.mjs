// The calligraphy styles in the iPhone app's letters window (src/ui/WordExtras.tsx): Amiri, Reem Kufi and
// Rakkas, trimmed to the letters and marks Durar's headwords use, as small WOFF2 files loaded only when the
// window opens (Naskh and Ruqʿa are the site's own Noto Naskh Arabic and Aref Ruqaa). Run it after adding
// words or updating the @fontsource packages, then commit src/assets/fonts/.
//   node scripts/subset-calligraphy.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const words = JSON.parse(readFileSync(join(ROOT, 'src/data/words.json'), 'utf8'));
// Every character of every headword, and a space and the tatweel for joining.
const text = [...new Set(words.map((w) => w.ar).join('') + ' ـ')].join('');

const FONTS = [
  ['amiri', 'amiri/files/amiri-arabic-400-normal.woff2'],
  ['reem-kufi', 'reem-kufi/files/reem-kufi-arabic-500-normal.woff2'],
  ['rakkas', 'rakkas/files/rakkas-arabic-400-normal.woff2'],
];
for (const [name, file] of FONTS) {
  const source = readFileSync(join(ROOT, 'node_modules/@fontsource', file));
  const cut = await subsetFont(source, text, { targetFormat: 'woff2' });
  writeFileSync(join(ROOT, `src/assets/fonts/calligraphy-${name}.woff2`), cut);
  console.log(`calligraphy-${name}.woff2: ${(source.length / 1000).toFixed(1)} kB → ${(cut.length / 1000).toFixed(1)} kB`);
}
