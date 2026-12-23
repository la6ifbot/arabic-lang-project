// Post-build step: writes a static, crawlable HTML page for every word at dist/word/<slug>/index.html
// (unique <title>, description, canonical, Open Graph / Twitter tags, JSON-LD and the card's text),
// and every topic at dist/sea/<topic>/index.html (both languages, the word list), plus sitemap.xml
// when SITE_URL is set. Live visitors get the same SPA, which boots into that word.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME_CARD, cardAlt, cardUrl } from '../shared/cards.ts';
import { deepFlag } from '../shared/flags.ts';
import { wordAudio } from '../shared/audio.ts';
import { IMAGE_ORIGIN } from '../shared/site.ts';
import { wordSections } from '../shared/wordPage.ts';
import { wordTerm, wordTitle } from '../shared/wordTitle.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const words = JSON.parse(readFileSync(join(root, 'src/data/words.json'), 'utf8'));
// Topics with no words yet get no page (the live picker hides them too).
const topics = JSON.parse(readFileSync(join(root, 'src/data/topics.json'), 'utf8'))
  .sort((a, b) => a.order - b.order)
  .filter((t) => words.some((w) => w.topics.includes(t.id)));
const topicById = new Map(topics.map((t) => [t.id, t]));
// Topic pages' search-matched titles and introductions (decision 13); the app shows the same text.
const topicTitles = JSON.parse(readFileSync(join(root, 'src/data/topic-titles.json'), 'utf8'));
const topicIntros = JSON.parse(readFileSync(join(root, 'src/data/topic-intros.json'), 'utf8'));
const template = readFileSync(join(dist, 'index.html'), 'utf8');
const SITE = (process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.URL || '').replace(/\/$/, '');
const site = SITE && !/^https?:\/\//.test(SITE) ? `https://${SITE}` : SITE;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const HIDDEN = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';

// Card images live on img.durar.space (shared/cards.ts), uploaded by CI under content-hashed names.
const SITE_IMAGE = { src: cardUrl('og', HOME_CARD), alt: 'Durar (دُرَر): Arabic words, like pearls' };

/** og:image / twitter:image, emitted (like og:url) only when the site URL is known. */
function imageTags(image) {
  if (!site || !image) return [];
  const { src } = image;
  return [
    `<meta property="og:image" content="${src}" />`,
    `<meta property="og:image:type" content="${src.endsWith('.jpg') ? 'image/jpeg' : 'image/png'}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(image.alt)}" />`,
    `<meta name="twitter:image" content="${src}" />`,
    `<meta name="twitter:image:alt" content="${esc(image.alt)}" />`,
  ];
}

function head({ title, description, path, type = 'article', extra = '', noindex = false, image = SITE_IMAGE }) {
  const url = site && !noindex ? `${site}${path}` : '';
  const images = noindex ? [] : imageTags(image);
  return [
    `<title>${esc(title)}</title>`,
    noindex && `<meta name="robots" content="noindex" />`,
    `<meta name="description" content="${esc(description)}" />`,
    url && `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="Durar · درر" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    url && `<meta property="og:url" content="${url}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:locale:alternate" content="ar_AR" />`,
    ...images.slice(0, 5),
    `<meta name="twitter:card" content="${images.length ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    ...images.slice(5),
    extra,
  ]
    .filter(Boolean)
    .join('\n    ');
}

/** The readable word page (decision 12): what the card shows, plus how to say and write the word. */
function article(w) {
  const topicsOf = w.topics.map((id) => topicById.get(id)).filter(Boolean);
  const audio = `${IMAGE_ORIGIN}/${wordAudio(w).word}`;
  return `<article id="seo-word" style="${HIDDEN}">
      <h1>${esc(wordTerm(w))} in Arabic: <span lang="ar" dir="rtl">${esc(w.ar)}</span> (${esc(w.translit)})</h1>
      ${wordSections(w, { topics: topicsOf, audio, interactive: true, meaning: true })}
      <p><a href="/">Durar — more Arabic words</a></p>
    </article>`;
}

const inject = (html, headHtml, bodyHtml) =>
  html.replace(/<!--seo:start-->[\s\S]*<!--seo:end-->/, headHtml).replace('<!--seo:body-->', bodyHtml);

for (const w of words) {
  const title = wordTitle(w);
  const ex = w.examples[0];
  const description = `${w.ar} (${w.translit}): ${w.meanings.join('; ')}. Example: ${ex.ar} — “${ex.en}”`;
  const path = `/word/${w.slug}`;
  const url = site && `${site}${path}`;
  const term = {
    '@type': 'DefinedTerm',
    ...(url && { '@id': `${url}#term` }),
    name: w.ar,
    alternateName: w.translit,
    description: w.meanings.join('; '),
    inLanguage: 'ar',
    ...(url && { url }),
    inDefinedTermSet: { '@type': 'DefinedTermSet', name: 'Durar · درر' },
  };
  // Decision 14: the term, breadcrumbs (Durar › Flowers & scent › Musk) and the recording. No FAQ.
  const graph = [term];
  if (site) {
    const topic = topicById.get(w.topics[0]);
    const crumbs = [
      { name: 'Durar', item: `${site}/` },
      ...(topic ? [{ name: topic.name.en, item: `${site}/sea/${topic.id}` }] : []),
      { name: `${wordTerm(w)} · ${w.ar}`, item: url },
    ];
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, ...c })),
    });
    graph.push({
      '@type': 'AudioObject',
      name: `How to say ${w.ar} (${w.translit})`,
      contentUrl: `${IMAGE_ORIGIN}/${wordAudio(w).word}`,
      encodingFormat: 'audio/mpeg',
      inLanguage: 'ar',
      about: { '@id': `${url}#term` },
    });
  }
  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };
  const html = inject(
    template,
    head({ title, description, path, image: { src: cardUrl('og', w), alt: cardAlt(w) }, extra: `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` }),
    article(w),
  );
  const out = join(dist, 'word', w.slug, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
}

// Topic pages: the sea filtered to one topic for live visitors; an intro and the word list for crawlers.
for (const t of topics) {
  const list = words.filter((w) => w.topics.includes(t.id));
  const path = `/sea/${t.id}`;
  const heading = topicTitles[t.id] ?? `${t.name.en}: Arabic words`;
  // The same title as the app's (src/lib/topics.ts, topicTitle).
  const title = `${heading} | Durar`;
  const description = `${t.description.en} ${list.length} Arabic words with meanings, pronunciation and examples.`;
  const set = {
    '@type': 'DefinedTermSet',
    name: `${t.name.en} · ${t.name.ar}`,
    description: t.description.en,
    inLanguage: ['ar', 'en'],
    ...(site && { url: `${site}${path}` }),
    hasDefinedTerm: list.map((w) => ({
      '@type': 'DefinedTerm',
      name: w.ar,
      alternateName: w.translit,
      ...(site && { url: `${site}/word/${w.slug}` }),
    })),
  };
  // Decision 14: breadcrumbs, Durar › Flowers & scent.
  const graph = [set];
  if (site) {
    graph.push({
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Durar', item: `${site}/` },
        { '@type': 'ListItem', position: 2, name: t.name.en, item: `${site}${path}` },
      ],
    });
  }
  const jsonLd = { '@context': 'https://schema.org', '@graph': graph };
  const intro = (topicIntros[t.id] ?? [t.description.en]).map((para) => `<p>${esc(para)}</p>`).join('\n      ');
  const body = `<article id="seo-word" style="${HIDDEN}">
      <h1>${esc(heading)}</h1>
      <p>${esc(t.name.en)} · <span lang="ar" dir="rtl">${esc(t.name.ar)}</span>: ${list.length} words</p>
      ${intro}
      <p lang="ar" dir="rtl">${esc(t.description.ar)}</p>
      <h2>The words</h2>
      <ul>${list.map((w) => `<li><a href="/word/${w.slug}"><span lang="ar">${esc(w.ar)}</span> (${esc(w.translit)})</a> — ${esc(w.meanings[0])}</li>`).join('')}</ul>
      <p><a href="/">The whole sea · <span lang="ar">البحر كله</span></a></p>
    </article>`;
  const html = inject(
    template,
    head({ title, description, path, type: 'website', extra: `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` }),
    body,
  );
  const out = join(dist, 'sea', t.id, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
}

// App pages. The Library is personal: never indexed, never in the sitemap.
const pages = [
  {
    path: '/library',
    title: 'My Pearls · Durar',
    description: 'The Arabic words you have saved on Durar.',
    noindex: true,
  },
  // While The Deep is parked (shared/flags.ts), /deep names nothing; the app sends it to the sea.
  deepFlag(process.env)
    ? {
        path: '/deep',
        title: 'The Deep · Durar',
        description: 'The Deep: divers on Durar who chose to be seen, ranked by how deep their pearls have sunk.',
        noindex: true,
      }
    : { path: '/deep', title: 'Durar', description: 'Durar', noindex: true },
  {
    path: '/subscribe/confirm',
    title: 'Confirm your subscription · Durar',
    description: 'Confirm your Pearl of the Day email subscription.',
    noindex: true,
  },
  {
    path: '/unsubscribe',
    title: 'Unsubscribe · Durar',
    description: 'Unsubscribe from the Pearl of the Day email.',
    noindex: true,
  },
  {
    path: '/privacy',
    title: 'Privacy · Durar',
    description: 'What Durar stores about you (very little), why, where, and how to delete it.',
  },
  {
    path: '/credits',
    title: 'Credits · Durar',
    description: 'Who made the pictures and fonts on Durar, and the licences they are shared under.',
  },
  {
    path: '/support',
    title: 'Help & support · Durar',
    description: 'How to use Durar, its iPhone app and widget, answers to common questions, and how to reach us.',
  },
];
for (const page of pages) {
  const out = join(dist, page.path.slice(1), 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, inject(template, head({ ...page, type: 'website' }), ''));
}

// durar.space/app: the link to share for the iPhone app (the owner, 23 Dec 2026: WhatsApp zooms into the picture of
// Apple's own link). A page by itself, without the site's code; its picture is drawn by scripts/app-preview.mjs.
const APP_ID = '6844095030';
const appPage = {
  path: '/app',
  title: 'Durar for iPhone: Arabic words, like pearls',
  description: 'Meet one beautiful Arabic word at a time, with its meaning, a sentence and its sound. Free on the App Store.',
};
mkdirSync(join(dist, 'app'), { recursive: true });
writeFileSync(
  join(dist, 'app/index.html'),
  `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#04141d" />
    <meta name="apple-itunes-app" content="app-id=${APP_ID}" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    ${head({ ...appPage, type: 'website', image: { src: `${site}/app-preview.jpg`, alt: 'Durar (دُرَر) for iPhone: Arabic words, like pearls' } })}
    <style>
      body { margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; background: linear-gradient(#17505c, #04141d 70%) #04141d; color: #f2eee4; font: 1.05rem/1.6 -apple-system, 'Segoe UI', Roboto, sans-serif; }
      main { max-width: 26rem; padding: 2.5rem 1.5rem; text-align: center; }
      img { border-radius: 26px; box-shadow: 0 18px 50px rgba(0, 0, 0, 0.4); }
      h1 { margin: 1.2rem 0 0; font: 500 2.2rem/1.3 Georgia, 'Times New Roman', serif; }
      p { margin: 0.8rem 0 0; color: #c9dde0; }
      .get { display: inline-block; margin-top: 1.8rem; padding: 0.85rem 1.7rem; border-radius: 999px; background: #e8f5f4; color: #06222d; font-weight: 600; text-decoration: none; }
      .web { color: #c9dde0; }
      a:focus-visible { outline: 3px solid #7fd6d6; outline-offset: 3px; }
    </style>
  </head>
  <body>
    <main>
      <img src="/icons/icon-512.png" width="120" height="120" alt="" />
      <h1>Durar · <span lang="ar" dir="rtl">دُرَر</span></h1>
      <p>Meet one beautiful Arabic word at a time, with its meaning, a sentence and its sound.</p>
      <p lang="ar" dir="rtl">كلمات عربية جميلة كاللآلئ، كلمةً كلمة، بمعناها وجملتها وصوتها.</p>
      <a class="get" href="https://apps.apple.com/app/id${APP_ID}">Get it on the App Store</a>
      <p>Free, for iPhone. Or <a class="web" href="/">open Durar in your browser</a>.</p>
    </main>
  </body>
</html>
`,
);

// The fonts' licence texts (SIL OFL 1.1 asks for them to travel with the font files we serve), linked from /credits.
const credits = JSON.parse(readFileSync(join(root, 'src/data/credits.json'), 'utf8'));
mkdirSync(join(dist, 'licenses'), { recursive: true });
for (const f of credits.fonts) copyFileSync(join(root, 'node_modules', f.package, 'LICENSE'), join(dist, 'licenses', `${f.package.split('/')[1]}.txt`));

// Home: keep default tags, add canonical + a crawlable index of every word.
const index = `<nav id="seo-word" style="${HIDDEN}" aria-label="All words"><ul>${topics
  .map((t) => `<li><a href="/sea/${t.id}">${esc(t.name.en)} · <span lang="ar">${esc(t.name.ar)}</span></a></li>`)
  .join('')}</ul><ul>${words
  .map((w) => `<li><a href="/word/${w.slug}" lang="ar">${esc(w.ar)}</a> — ${esc(w.meanings[0])}</li>`)
  .join('')}</ul></nav>`;
const home = inject(
  template,
  head({
    title: 'Durar · درر — Arabic words, like pearls',
    description:
      'Durar is an immersive, underwater world of beautiful Arabic words. Swipe through pearls of vocabulary — each with its meaning and example sentences.',
    path: '/',
    type: 'website',
  }),
  index,
);
writeFileSync(join(dist, 'index.html'), home);

// Not found: a static page Vercel serves with a real 404 status for any path that isn't a file
// (vercel.json has no catch-all rewrite, so every app route must be prerendered above). It uses
// the app's stylesheet but none of its JavaScript; a few lines of script search the words.
const stylesheet = template.match(/<link rel="stylesheet"[^>]*>/)?.[0] ?? '';
const lost = words.map((w) => ({ s: w.slug, ar: w.ar, tr: w.translit, en: w.meanings.join('; ') }));
// Its search script is a separate file, so the Content-Security-Policy needs no inline scripts.
const lostScript = `  (() => {
    const words = ${JSON.stringify(lost).replace(/</g, '\\u003c')};
    const ar = (s) => s.replace(/[\\u0610-\\u061a\\u064b-\\u065f\\u0670\\u06d6-\\u06ed\\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    const la = (s) => s.normalize('NFD').replace(/\\p{M}/gu, '').replace(/[ʿʾ'’\`-]/g, '').toLowerCase();
    const form = document.querySelector('.lost-search');
    const input = form.querySelector('input');
    const status = form.querySelector('.lost-status');
    const list = form.querySelector('.lost-results');
    form.hidden = false;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      list.querySelector('a')?.click();
    });
    input.addEventListener('input', () => {
      // Best matches first: the word itself, then a meaning that is a whole word, then the rest.
      const q = input.value.trim();
      const isAr = /[\\u0600-\\u06ff]/.test(q);
      const nq = isAr ? ar(q).replace(/^ال/, '') : la(q);
      const c = nq.replace(/\\s+/g, '');
      const hits = !nq ? [] : words.map((w) => {
        let s = 0;
        if (isAr) {
          const a = ar(w.ar);
          s = a === nq ? 100 : a.startsWith(nq) ? 70 : a.includes(nq) ? 40 : 0;
        } else {
          const t = la(w.tr).replace(/\\s+/g, '');
          const en = la(w.en);
          const mw = en.split(/[^a-z]+/);
          s = t === c ? 100 : t.startsWith(c) ? 75 : 0;
          if (mw.includes(nq)) s = Math.max(s, 90);
          else if (mw.some((m) => m.startsWith(nq))) s = Math.max(s, 60);
          else if (nq.length > 2 && en.includes(nq)) s = Math.max(s, 35);
        }
        return { w, s };
      }).filter((h) => h.s).sort((a, b) => b.s - a.s).map((h) => h.w);
      list.replaceChildren(...hits.slice(0, 6).map((w) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = '/word/' + w.s;
        const word = document.createElement('span');
        word.lang = 'ar';
        word.dir = 'rtl';
        word.textContent = w.ar;
        const en = document.createElement('span');
        en.className = 'lost-en';
        en.textContent = w.tr + ' · ' + w.en.split(';')[0];
        a.append(word, en);
        li.append(a);
        return li;
      }));
      status.textContent = !nq ? '' : hits.length ? hits.length + (hits.length === 1 ? ' word' : ' words') : 'No word matches that yet.';
    });
  })();
`;
const lostJs = `lost-${createHash('sha256').update(lostScript).digest('hex').slice(0, 8)}.js`;
writeFileSync(join(dist, 'assets', lostJs), lostScript);
const notFound = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#041621" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>Page not found · Durar</title>
    ${stylesheet}
    <style>
      .lost { display: grid; justify-items: center; gap: 18px; text-align: center; }
      .lost-pearl { position: relative; width: 74px; height: 74px; margin-top: 4vh; border-radius: 50%;
        background: radial-gradient(circle at 34% 30%, #fffdf6 0 8%, #f3ece0 22%, #cfdcdc 52%, #8fa8ac 78%, #5d7a80 100%);
        box-shadow: 0 0 40px rgba(127, 214, 214, 0.25), inset -6px -8px 18px rgba(30, 60, 70, 0.45);
        animation: lost-drift 9s var(--ease-water) infinite alternate; }
      .lost-pearl::after { content: ''; position: absolute; inset: 0; border-radius: inherit; opacity: 0.35;
        background: conic-gradient(from 200deg, #f6d8ff, #c8fff4, #fff4d8, #d8e8ff, #ffd8ec, #f6d8ff); mix-blend-mode: soft-light; }
      @keyframes lost-drift { from { transform: translate(-14px, 6px) rotate(-8deg); } to { transform: translate(14px, -10px) rotate(8deg); } }
      .lost .page-title { margin: 0; }
      .lost-text { max-width: 34rem; margin: 0; font: 500 1.2rem/1.5 var(--font-en); color: var(--ink-soft); text-wrap: balance; }
      .lost-search { width: min(26rem, 100%); }
      .lost-search label { display: block; margin-bottom: 8px; font: italic 500 1.05rem/1.2 var(--font-en); color: var(--ink-soft); }
      .lost-search input { width: 100%; box-sizing: border-box; min-height: 46px; padding: 0 18px; border-radius: 999px;
        border: 1px solid var(--glass-edge); background: rgba(8, 34, 46, 0.5); color: var(--ink); font: 400 1rem/1 var(--font-ui); }
      .lost-search input::placeholder { color: var(--ink-soft); }
      .lost-search input:focus-visible { outline: none; border-color: rgba(190, 240, 240, 0.4); box-shadow: 0 0 0 3px rgba(127, 214, 214, 0.3); }
      .lost-results { display: grid; gap: 6px; margin: 10px 0 0; padding: 0; list-style: none; text-align: start; }
      .lost-results a { display: flex; align-items: baseline; gap: 12px; padding: 8px 14px; border-radius: 14px;
        color: var(--ink); text-decoration: none; background: rgba(8, 34, 46, 0.42); }
      .lost-results a:hover, .lost-results a:focus-visible { outline: none; background: rgba(127, 214, 214, 0.14); }
      .lost-results a:focus-visible { box-shadow: 0 0 0 3px rgba(127, 214, 214, 0.3); }
      .lost-results [lang='ar'] { font: 600 1.4rem/1.4 var(--font-ar); }
      .lost-results .lost-en { font: 500 1rem/1.3 var(--font-en); color: var(--ink-soft); }
      .lost-status { min-height: 1.2em; margin: 8px 0 0; font: italic 500 0.95rem/1.2 var(--font-en); color: var(--ink-soft); }
      .lost-home { display: inline-block; margin-top: 8px; padding: 12px 26px; border-radius: 999px; border: 1px solid rgba(190, 240, 240, 0.35);
        color: var(--ink); text-decoration: none; font: 500 1.15rem/1 var(--font-en); background: rgba(127, 214, 214, 0.12); }
      .lost-home:hover, .lost-home:focus-visible { outline: none; background: rgba(127, 214, 214, 0.22); box-shadow: 0 0 0 3px rgba(127, 214, 214, 0.3); }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="page-light" aria-hidden="true"></div>
      <header class="page-top">
        <a class="page-back" href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>Back to the sea</a>
        <a class="brand" href="/"><span class="brand-ar" lang="ar">دُرَر</span><span class="sr-only"> Durar home</span></a>
        <span></span>
      </header>
      <main class="page-main lost">
        <div class="lost-pearl" aria-hidden="true"></div>
        <h1 class="page-title"><span class="page-title-ar" lang="ar" dir="rtl">دُرَّةٌ ضَائِعَةٌ</span>A lost pearl</h1>
        <p class="lost-text">This page isn’t in the sea. The link may be mistyped, or the page has drifted away.</p>
        <form class="lost-search" role="search" hidden>
          <label for="lost-q">Look for a word instead</label>
          <input id="lost-q" type="search" dir="auto" autocomplete="off" spellcheck="false" placeholder="ابحث · search" />
          <p class="lost-status" role="status"></p>
          <ul class="lost-results"></ul>
        </form>
        <a class="lost-home" href="/">Back to the sea</a>
      </main>
    </div>
    <script src="/assets/${lostJs}" defer></script>
  </body>
</html>
`;
writeFileSync(join(dist, '404.html'), notFound);

if (site) {
  const urls = ['/', appPage.path, ...pages.filter((p) => !p.noindex).map((p) => p.path), ...topics.map((t) => `/sea/${t.id}`), ...words.map((w) => `/word/${w.slug}`)];
  writeFileSync(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${site}${u}</loc></url>`)
      .join('\n')}\n</urlset>\n`,
  );
  writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
} else {
  console.warn('prerender: SITE_URL not set — skipping sitemap.xml and absolute canonical/og:url tags.');
}
console.log(`prerender: wrote ${words.length} word pages and ${topics.length} topic pages.`);
