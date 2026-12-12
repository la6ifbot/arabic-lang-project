// The App Store screenshots with headlines (docs/app-store/LISTING.md): each picture from
// scripts/app-store-shots.mjs, smaller, on Durar's deep sea, under one line that says what it shows, in
// English and in Arabic, at Apple's 6.9-inch size (1290 × 2796). The site's own faces: Cormorant Garamond
// for English, Noto Naskh Arabic for Arabic.
//   node scripts/app-store-shots.mjs && node scripts/app-store-frames.mjs
// Writes app-store-shots/<en|ar>-store/<n>-<name>.png (git-ignored).
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const HEADLINES = {
  card: ['One beautiful Arabic word at a time', 'كلمة عربية جميلة في كل مرة'],
  'word-links': ['Tap a word to light its meaning', 'اضغط على كلمة لتضيء معناها'],
  letters: ['See how every letter is written', 'انظر كيف يُكتب كل حرف'],
  calligraphy: ['The word in five calligraphy styles', 'الكلمة بخمسة خطوط عربية'],
  'words-to-learn': ['An everyday word from every sentence', 'كلمة يومية من كل جملة'],
  seas: ['Seas of topics, or the whole sea shuffled', 'بحور من المواضيع، أو البحر كله عشوائيًا'],
  'sea-introduction': ['A short, poetic story for each sea', 'حكاية قصيرة شاعرية لكل بحر'],
  'reminder-and-widget': ['A daily reminder and a Home Screen widget', 'تذكير يومي وأداة للشاشة الرئيسية'],
};

const font = (path) => `data:font/woff2;base64,${readFileSync(join('node_modules/@fontsource', path)).toString('base64')}`;
const FACES = `
  @font-face { font-family: 'Frame Serif'; font-weight: 600; src: url(${font('cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2')}); }
  @font-face { font-family: 'Frame Arabic'; font-weight: 700; src: url(${font('noto-naskh-arabic/files/noto-naskh-arabic-arabic-700-normal.woff2')}); }
`;

function page(headline, shot, lang) {
  const ar = lang === 'ar';
  return `<!doctype html><html lang="${lang}" dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
    ${FACES}
    html, body { margin: 0; width: 430px; height: 932px; overflow: hidden; }
    body {
      background:
        radial-gradient(120% 60% at 50% 0%, rgba(127, 214, 214, 0.22), transparent 60%),
        linear-gradient(#1b4d58, #0a2a33 55%, #03121a);
      display: flex; flex-direction: column; align-items: center;
    }
    h1 {
      margin: 64px 34px 0; text-align: center; color: #f2ede0;
      font: ${ar ? "700 34px/1.5 'Frame Arabic'" : "600 38px/1.12 'Frame Serif'"};
      letter-spacing: ${ar ? '0' : '-0.2px'};
      text-shadow: 0 2px 18px rgba(0, 0, 0, 0.35);
    }
    .pearl { width: 9px; height: 9px; margin-top: 22px; border-radius: 50%;
      background: radial-gradient(circle at 36% 30%, #fff, #9fc6cc); box-shadow: 0 0 12px rgba(160, 230, 230, 0.7); }
    .phone { margin-top: 24px; width: 304px; border-radius: 36px; overflow: hidden;
      box-shadow: 0 30px 70px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(190, 240, 240, 0.22); }
    .phone img { display: block; width: 100%; }
  </style></head><body><h1>${headline}</h1><div class="pearl"></div><div class="phone"><img src="${shot}"></div></body></html>`;
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
const tab = await context.newPage();
for (const lang of ['en', 'ar']) {
  const from = `app-store-shots/${lang}`;
  if (!existsSync(from)) continue;
  const to = `app-store-shots/${lang}-store`;
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from).filter((f) => f.endsWith('.png')).sort()) {
    const name = file.replace(/^\d+-|\.png$/g, '');
    const headline = HEADLINES[name]?.[lang === 'ar' ? 1 : 0];
    if (!headline) throw new Error(`no headline for ${name}`);
    const shot = `data:image/png;base64,${readFileSync(join(from, file)).toString('base64')}`;
    await tab.setContent(page(headline, shot, lang));
    await tab.evaluate(() => document.fonts.ready);
    await tab.screenshot({ path: join(to, file) });
    console.log(join(to, file));
  }
}
await browser.close();
