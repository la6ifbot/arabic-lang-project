// Draws public/app-preview.jpg (1200 × 630), the picture WhatsApp and others show for durar.space/app.
// Everything sits in the middle 630 × 630, so a square crop keeps it whole. Run by hand: node scripts/app-preview.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const root = join(import.meta.dirname, '..');
const b64 = (f) => readFileSync(join(root, f)).toString('base64');
const font = (name, f) => `@font-face{font-family:${name};src:url(data:font/woff2;base64,${b64(`node_modules/@fontsource/${f}`)})}`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
${font('En', 'cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2')}
${font('Ar', 'noto-naskh-arabic/files/noto-naskh-arabic-arabic-600-normal.woff2')}
body{margin:0;width:1200px;height:630px;display:grid;place-content:center;justify-items:center;text-align:center;color:#f2eee4;
  background:radial-gradient(70% 90% at 50% 20%,#23707d,transparent),linear-gradient(#12424e,#04141d)}
img{width:250px;height:250px;border-radius:56px;box-shadow:0 24px 70px rgba(0,0,0,.45)}
h1{margin:26px 0 0;font:84px/1.15 En,Ar} p{margin:8px 0 0;font:43px/1.3 En;color:#cfe4e6}
</style><img src="data:image/png;base64,${b64('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')}">
<h1>Durar · <span dir="rtl">دُرَر</span></h1><p>Arabic words, like pearls</p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, 'public/app-preview.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
