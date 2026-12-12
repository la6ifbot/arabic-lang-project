// The iPhone widget's files (ios/App/DurarWidget; the owner, 10 Dec 2026: "a word everyday in a minimalistic
// way and very mindfull"), made by `npm run build:ios` before every iOS build, never committed:
//   • widget-words.json: the Pearl of the Day for the next DAYS days from today (Amsterdam), worked out
//     by the same schedule as the site and the email (shared/pearlOfTheDay.ts), so the widget always
//     shows the day's word, and each word's few lines (Arabic, how to say it, meaning, one sentence).
//   • NotoNaskhArabic.ttf: the site's Arabic face, trimmed to the letters the widget writes, as
//     TrueType (a widget can't use the web's WOFF2). Its English lines use Apple's own serif.
// Run: npx tsx scripts/ios-widget.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';
import { addDays, amsterdamDate, pearlForDate } from '../shared/pearlOfTheDay.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'ios/App/DurarWidget');
/** How far ahead the widget knows the day's word; every app update starts it again from its build day. */
export const DAYS = 400;
/** What the widget writes besides the words: its Arabic heading. */
const EXTRA_ARABIC = 'دُرَّةُ اليَوْم';

/**
 * The widget's data: from `start`, day i shows words[days[i]]: [Arabic, how to say it, meaning, sentence, its
 * translation, slug]; the slug makes its tap open that word in the app (durar://word/<slug>).
 */
export function widgetWords(words, start = amsterdamDate(), days = DAYS) {
  const index = new Map();
  const list = [];
  const schedule = [];
  for (let i = 0; i < days; i++) {
    const slug = pearlForDate(addDays(start, i), words);
    if (!index.has(slug)) {
      const w = words.find((x) => x.slug === slug);
      const ex = w.examples[0] ?? { ar: '', en: '' };
      index.set(slug, list.length);
      list.push([w.ar, w.translit, w.meanings[0], ex.ar, ex.en, w.slug]);
    }
    schedule.push(index.get(slug));
  }
  return { start, days: schedule, words: list };
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const words = JSON.parse(readFileSync(join(ROOT, 'src/data/words.json'), 'utf8'));
  const data = widgetWords(words);
  writeFileSync(join(OUT, 'widget-words.json'), JSON.stringify(data));

  const arabic = [...new Set(data.words.map((w) => w[0] + w[3]).join('') + EXTRA_ARABIC + ' ')].join('');
  const source = readFileSync(join(ROOT, 'node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff2'));
  const naskh = await subsetFont(source, arabic, { targetFormat: 'truetype' });
  writeFileSync(join(OUT, 'NotoNaskhArabic.ttf'), naskh);
  console.log(`ios-widget: ${data.days.length} days from ${data.start}, ${data.words.length} words; Arabic face ${naskh.length} bytes`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
