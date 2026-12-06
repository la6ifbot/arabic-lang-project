// Draws the iPhone app's icon and launch image from public/favicon.svg (the pearl), with Playwright's
// Chromium, like scripts/app-icons.mjs does for the website. Run by hand after changing the favicon:
// `node scripts/ios-assets.mjs`.
//   AppIcon-512@2x.png (1024): the favicon as a full-bleed square with no transparency (Apple rounds
//     the corners itself and refuses icons with an alpha channel).
//   splash-2732x2732*.png: the pearl alone on the app's background (#020b14, capacitor.config.ts),
//     shown while the app starts. The launch screen crops it to the phone's shape, keeping the middle.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const root = join(import.meta.dirname, '..');
const assets = join(root, 'ios', 'App', 'App', 'Assets.xcassets');
const favicon = readFileSync(join(root, 'public', 'favicon.svg'), 'utf8');
const square = favicon.replace(/ rx="[\d.]+"/, '');
if (square === favicon) throw new Error('favicon.svg has no rounded background rect to square off');
const pearl = favicon.replace(/\s*<rect [^>]*\/>/, '').replace('viewBox="0 0 64 64"', 'viewBox="13 14 38 38"');
if (pearl === favicon) throw new Error('favicon.svg has no background rect to leave out');

const BACKGROUND = '#020b14';
const SPLASH = 2732;
const PEARL = 320; // about 95 points across on an iPhone, once the launch screen scales the image to fit

const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
const page = await browser.newPage();

async function draw(path, size, html) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;width:${size}px;height:${size}px;overflow:hidden}</style>${html}`);
  await page.screenshot({ path, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`${path.slice(root.length + 1)}  ${size}×${size}`);
}

await draw(
  join(assets, 'AppIcon.appiconset', 'AppIcon-512@2x.png'),
  1024,
  square.replace('<svg ', '<svg width="1024" height="1024" style="display:block" '),
);
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  await draw(
    join(assets, 'Splash.imageset', name),
    SPLASH,
    `<div style="width:100%;height:100%;display:grid;place-items:center;background:${BACKGROUND}">` +
      pearl.replace('<svg ', `<svg width="${PEARL}" height="${PEARL}" `) +
      '</div>',
  );
}
await browser.close();
