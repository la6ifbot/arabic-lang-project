// The App Store screenshots (docs/app-store/LISTING.md): the iPhone app's main screens at 1290 × 2796 (Apple's
// 6.9" size, an iPhone 430 × 932 points at 3×), in English and in Arabic, from the built site in Chromium
// as the app (the same stand-in as the tests). A status bar and home indicator are drawn over the page
// and the app's top bar and buttons sit where an iPhone's safe areas put them.
//   npm run build && npm run preview   (in another terminal)
//   node scripts/app-store-shots.mjs [http://localhost:4173] [letters,calligraphy]   (only these screens)
// Writes app-store-shots/<en|ar>/<n>-<name>.png (git-ignored).
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:4173';
const ONLY = process.argv[3]?.split(',');
const W = 430;
const H = 932;

/** Where an iPhone's notch and home indicator are, and what the app's styles do with them there. */
const SAFE_AREAS = `
  .safe-probe { padding: 59px 0 34px !important; }
  .topbar { top: 59px !important; }
  .controls { bottom: 46px !important; }
`;

/** A plain iPhone status bar (9:41, full signal and battery) and home indicator, over the page. */
function drawPhoneChrome() {
  const bar = document.createElement('div');
  bar.setAttribute('aria-hidden', 'true');
  bar.style.cssText =
    'position:fixed;top:0;left:0;right:0;height:54px;z-index:99999;display:flex;align-items:center;' +
    'justify-content:space-between;padding:6px 34px 0 50px;box-sizing:border-box;pointer-events:none;' +
    "color:#fff;font:600 17px/1 'Liberation Sans',Arial,sans-serif;letter-spacing:-0.2px";
  bar.innerHTML =
    '<span>9:41</span><span style="display:flex;gap:7px;align-items:center">' +
    '<svg width="18" height="12" viewBox="0 0 18 12" fill="#fff"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>' +
    '<svg width="16" height="12" viewBox="0 0 16 12" fill="#fff"><path d="M8 2.3c2.4 0 4.6.9 6.2 2.5l1.2-1.2A10.4 10.4 0 0 0 8 .6 10.4 10.4 0 0 0 .6 3.6l1.2 1.2A8.8 8.8 0 0 1 8 2.3Zm0 3.3c1.5 0 2.9.6 3.9 1.6l1.2-1.2A7.2 7.2 0 0 0 8 3.9a7.2 7.2 0 0 0-5.1 2.1l1.2 1.2c1-1 2.4-1.6 3.9-1.6Zm0 3.3c.6 0 1.2.2 1.6.7L8 11.2 6.4 9.6c.4-.5 1-.7 1.6-.7Z"/></svg>' +
    '<svg width="27" height="13" viewBox="0 0 27 13"><rect x=".5" y=".5" width="23" height="12" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2" fill="#fff"/><path d="M25 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="#fff" fill-opacity=".4"/></svg>' +
    '</span>';
  const home = document.createElement('div');
  home.setAttribute('aria-hidden', 'true');
  home.style.cssText =
    'position:fixed;left:50%;bottom:8px;width:144px;height:5px;margin-left:-72px;border-radius:3px;' +
    'background:#fff;z-index:99999;pointer-events:none';
  document.body.append(bar, home);
}

/**
 * The last screen: an iPhone Home Screen with the daily reminder arriving and Durar's widgets, drawn as
 * ios/App/DurarWidget/DurarWidget.swift lays them out (its colours, type sizes and order; New York, the
 * widget's serif, is stood in for by Noto Serif), the medium and the large, with a real word from the app.
 * The reminder reads as src/lib/dailyReminder.ts writes it.
 */
function homeScreen(lang) {
  const w = JSON.parse(readFileSync('src/data/words.json', 'utf8')).find((x) => x.slug === 'qamar');
  const ex = w.examples[0];
  const data = (path, type) => `data:${type};base64,${readFileSync(path).toString('base64')}`;
  const naskh = data('node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-400-normal.woff2', 'font/woff2');
  const icon = data('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 'image/png');
  const ar = lang === 'ar';
  const pearl = (size) =>
    `<i class="pearl" style="width:${size}px;height:${size}px;box-shadow:0 0 ${size * 0.6 * 2}px rgba(161,230,230,.5)"></i>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
    @font-face { font-family: 'Widget Naskh'; src: url(${naskh}); }
    * { box-sizing: border-box; }
    html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
    body {
      position: relative; font-family: 'Liberation Sans', Arial, sans-serif;
      background:
        radial-gradient(90% 45% at 80% 8%, rgba(255, 214, 170, 0.35), transparent 70%),
        linear-gradient(172deg, #1c2747 0%, #3e4a78 34%, #8d6f88 62%, #d49a7e 84%, #eac39a 100%);
    }
    .ar { font-family: 'Widget Naskh', serif; direction: rtl; }
    .serif { font-family: 'Noto Serif', 'DejaVu Serif', serif; }
    .it { font-style: italic; }
    .ink { color: rgb(242, 237, 224); }
    .soft { color: rgb(168, 201, 204); }
    .faint { color: rgba(168, 201, 204, 0.55); }
    .pearl { display: inline-block; flex: none; border-radius: 50%;
      background: radial-gradient(circle at 36% 30%, #fff, rgb(158, 199, 204) 70%); }
    .rule { height: 0.5px; background: rgba(168, 201, 204, 0.55); margin: 0 auto; }
    .widget {
      position: absolute; left: 33px; width: 364px; border-radius: 23px; overflow: hidden; padding: 16px;
      display: flex; flex-direction: column;
      background:
        radial-gradient(220px 220px at 50% 0%, rgba(128, 214, 214, 0.14), transparent),
        linear-gradient(rgb(13, 48, 59), rgb(3, 18, 26));
      box-shadow: 0 6px 24px rgba(10, 14, 30, 0.25);
    }
    .banner {
      position: absolute; top: 60px; left: 10px; right: 10px; border-radius: 22px; padding: 13px 14px;
      display: flex; gap: 11px; align-items: center; direction: ${ar ? 'rtl' : 'ltr'};
      background: rgba(246, 243, 240, 0.86); color: #111; box-shadow: 0 8px 30px rgba(10, 14, 30, 0.25);
    }
    .banner img { width: 38px; height: 38px; border-radius: 9px; flex: none; }
    .banner .t { display: flex; justify-content: space-between; font: 600 15px/1.3 inherit; }
    .banner .t span:last-child { font-weight: 400; font-size: 13px; color: rgba(60, 60, 67, 0.6); }
    .banner .b { font-size: 15px; line-height: 1.35; }
    .app { position: absolute; left: 33px; top: 762px; width: 64px; text-align: center; color: #fff;
      font-size: 12px; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.35); }
    .app img { width: 64px; height: 64px; border-radius: 14.5px; display: block; margin-bottom: 5px; }
  </style></head><body>
    <div class="banner">
      <img src="${icon}" alt="">
      <div style="flex:1">
        <div class="t"><span>${ar ? 'دُرَّةُ اليَوْم' : 'Pearl of the Day'}</span><span>${ar ? 'الآن' : 'now'}</span></div>
        <div class="b"><bdi class="ar" style="font-family:'Widget Naskh'">${w.ar}</bdi> · ${w.translit} · ${w.meanings[0]}</div>
      </div>
    </div>

    <div class="widget" style="top:166px;height:170px">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:center;gap:5px;margin-bottom:5px">${pearl(5)}
            <span class="faint" style="font:500 8px/1 'Liberation Sans',sans-serif;letter-spacing:1.3px">PEARL OF THE DAY</span></div>
          <div class="serif it soft" style="font-size:13px;line-height:1.3">${w.translit}</div>
          <div class="serif ink" style="font-size:14px;line-height:1.3">${w.meanings[0]}</div>
        </div>
        <div class="ar ink" style="font-size:38px;line-height:1.25;max-width:140px">${w.ar}</div>
      </div>
      <div style="flex:1"></div><div class="rule" style="width:28px"></div><div style="flex:1"></div>
      <div class="ar ink" style="font-size:15px;line-height:1.55;text-align:center">${ex.ar}</div>
      <div class="serif it soft" style="font-size:11px;line-height:1.3;text-align:center;margin-top:2px">${ex.en}</div>
    </div>

    <div class="widget" style="top:354px;height:382px;align-items:center;text-align:center;gap:8px">
      <div style="display:flex;align-items:center;gap:6px">${pearl(7)}
        <span class="ar faint" style="font-size:13px">دُرَّةُ اليَوْم</span>
        <span class="serif it faint" style="font-size:12px">· Pearl of the Day</span></div>
      <div style="flex:1"></div>
      <div class="ar ink" style="font-size:62px;line-height:1.3">${w.ar}</div>
      <div class="serif it soft" style="font-size:18px">${w.translit}</div>
      <div class="serif ink" style="font-size:16px">${w.meanings[0]}</div>
      <div style="flex:1"></div>
      <div class="rule" style="width:36px"></div>
      <div class="ar ink" style="font-size:19px;line-height:1.55">${ex.ar}</div>
      <div class="serif it soft" style="font-size:13px;line-height:1.3">${ex.en}</div>
    </div>

    <div class="app"><img src="${icon}" alt="">Durar</div>
  </body></html>`;
}

const settled = (page) => page.locator('.save-anchor[data-visible="true"]').waitFor({ state: 'attached', timeout: 30_000 });

/** The screens, in the order the store shows them. Each leaves the page ready to photograph. */
const SCREENS = [
  ['card', async (page) => {
    await page.goto(`${BASE}/word/durrah`);
    await settled(page);
  }],
  ['word-links', async (page) => {
    await page.goto(`${BASE}/word/durrah`);
    await settled(page);
    const anchor = page.locator('.save-anchor');
    await page.waitForFunction(() => /ar0\./.test(document.querySelector('.save-anchor')?.dataset.words ?? ''));
    const at = await anchor.evaluate((el) => {
      const hit = el.dataset.words.split(' ').find((w) => w.startsWith('ar0.2@'));
      const [fx, fy] = hit.split('@')[1].split(',').map(Number);
      const [l, t, r, b] = el.dataset.card.split(',').map(Number);
      return { x: l + fx * (r - l), y: t + fy * (b - t) };
    });
    await page.mouse.click(at.x, at.y);
  }],
  ['letters', async (page) => {
    await page.goto(`${BASE}/word/hikmah`);
    await settled(page);
    await page.locator('.save-anchor').getByTestId('anatomy-button').tap();
    await page.locator('.anat-panel').waitFor();
    await page.waitForTimeout(3500);
    // One letter chosen, so its four shapes show.
    await page.locator('.anat-row button').nth(1).tap();
    await page.waitForTimeout(800);
  }],
  ['calligraphy', async (page) => {
    await page.goto(`${BASE}/word/hikmah`);
    await settled(page);
    await page.locator('.save-anchor').getByTestId('anatomy-button').tap();
    await page.getByTestId('word-extras').waitFor();
    await page.waitForTimeout(3000);
    // Ruqʿa, the style of the دُرَر logo.
    await page.locator('.wx-dots button').nth(2).tap();
    await page.waitForTimeout(1200);
  }],
  ['words-to-learn', async (page) => {
    await page.goto(`${BASE}/word/ghaws`);
    await settled(page);
    await page.getByTestId('words-button').click();
    await page.getByRole('dialog').waitFor();
  }],
  ['seas', async (page) => {
    await page.goto(`${BASE}/word/najm`);
    await settled(page);
    await page.getByTestId('topic-picker').locator('.topics-button').click();
    await page.getByRole('menu').waitFor();
  }],
  ['sea-introduction', async (page) => {
    await page.goto(`${BASE}/sea/feeling`);
    await page.getByTestId('topic-intro').waitFor({ timeout: 30_000 });
  }],
  ['reminder-and-widget', async (page, lang) => {
    await page.setContent(homeScreen(lang));
    await page.evaluate(() => document.fonts.ready);
  }],
];

const browser = await chromium.launch();
for (const lang of ['en', 'ar']) {
  const dir = `app-store-shots/${lang}`;
  mkdirSync(dir, { recursive: true });
  for (const [i, [name, show]] of SCREENS.entries()) {
    if (ONLY && !ONLY.includes(name)) continue;
    const context = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
      locale: lang === 'ar' ? 'ar' : 'en-US',
    });
    await context.addInitScript((lang) => {
      Object.assign(window, { Capacitor: { isNativePlatform: () => true }, __DURAR_MOCK__: true });
      for (const [k, v] of Object.entries({
        'durar-help-seen': '1',
        'durar-word-tap': '{"tapped":true,"hinted":true}',
        'durar.nudge.v1': '1',
        'durar-anatomy-teach': '{"shown":3,"tapped":true}',
        'durar-ui-lang': lang,
        'durar-reminder': '{"on":true,"time":"08:00"}',
      }))
        localStorage.setItem(k, v);
    }, lang);
    const page = await context.newPage();
    await page.addInitScript((css) => {
      addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.append(s);
      });
    }, SAFE_AREAS);
    await show(page, lang);
    await page.waitForTimeout(1500);
    await page.evaluate(drawPhoneChrome);
    await page.screenshot({ path: `${dir}/${i + 1}-${name}.png` });
    console.log(`${dir}/${i + 1}-${name}.png`);
    await context.close();
  }
}
await browser.close();
