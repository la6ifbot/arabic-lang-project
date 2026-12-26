import { expect, test, type Page } from '@playwright/test';
import topics from '../src/data/topics.json' with { type: 'json' };
import { focused, focusedSlug, today, waitForScene } from './helpers';

async function touchSwipe(page: Page, fromX: number, toX: number, y: number) {
  const cdp = await page.context().newCDPSession(page);
  const steps = 10;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fromX, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: fromX + ((toX - fromX) * i) / steps, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

test('touch swipe works on a phone and nothing scrolls', async ({ page }) => {
  await page.goto('/');
  await waitForScene(page);
  const { width, height } = page.viewportSize()!;
  const start = await focusedSlug(page);
  await touchSwipe(page, width * 0.25, width * 0.9, height / 2);
  await expect(focused(page)).not.toHaveAttribute('data-slug', start);
  const overflow = await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight);
  expect(overflow).toBe(0);
  // Swipe right = the next card; the three buttons carry their words.
  await expect(page.getByTestId('btn-know')).toBeVisible();
  await expect(page.getByTestId('btn-next')).toContainText('Next');
  await expect(page.getByTestId('btn-previous')).toContainText('Previous');
  await expect(page.getByRole('combobox')).toBeVisible();
});

test('in the iPhone app a finger whose lift never arrived doesn’t stop swiping', async ({ page }) => {
  // What Capacitor's bridge adds inside the iPhone app (src/lib/nativeApp.ts).
  await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  await page.goto('/');
  await waitForScene(page);
  // A finger the page saw land but never saw lift: on the owner's iPhone (8 Dec 2026) swiping then
  // stopped for good, while the buttons still worked.
  await page.getByTestId('scene').dispatchEvent('pointerdown', { pointerId: 77, pointerType: 'touch', isPrimary: true, button: 0 });
  const { width, height } = page.viewportSize()!;
  const start = await focusedSlug(page);
  await touchSwipe(page, width * 0.25, width * 0.9, height / 2);
  await expect(focused(page)).not.toHaveAttribute('data-slug', start);
});

test.describe('mobile save', () => {
  test('tap the pearl to save on a phone', async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __DURAR_MOCK__: boolean }).__DURAR_MOCK__ = true;
      localStorage.setItem(
        'durar-mock-db',
        JSON.stringify({
          users: [{ id: 'u', email: 'phone@example.com', password: 'x', verified: true, provider: 'email' }],
          sessionUserId: 'u',
          saved: {},
          outbox: [],
        }),
      );
    });
    await page.goto('/word/najm');
    await waitForScene(page);
    await expect(page.getByTestId('account-button')).toBeVisible();
    const btn = page.getByTestId('save-button');
    await btn.tap();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('focused-word')).toHaveAttribute('data-slug', 'najm');
  });
});

/** Two fingers on the card, spreading or closing through each width in `widths`, then lifting. */
async function pinch(page: Page, cx: number, cy: number, ...widths: number[]) {
  const cdp = await page.context().newCDPSession(page);
  const pts = (d: number) => [
    { x: cx - d / 2, y: cy, id: 0 },
    { x: cx + d / 2, y: cy, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(widths[0]) });
  for (let w = 1; w < widths.length; w++) {
    for (let i = 1; i <= 5; i++) {
      const d = widths[w - 1] + ((widths[w] - widths[w - 1]) * i) / 5;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d) });
      await page.waitForTimeout(16);
    }
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** One finger dragging straight from (x, fromY) to (x, toY), with a little sideways wobble. */
async function verticalDrag(page: Page, x: number, fromY: number, toY: number) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY }] });
  for (let i = 1; i <= 5; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 6, y: fromY + ((toY - fromY) * i) / 5 }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Waits until the scene has drawn its first frames (the focused card has measured its text). */
async function sceneSettled(page: Page) {
  await waitForScene(page);
  await expect(page.locator('.boot')).toHaveAttribute('data-gone', 'true');
  await expect(page.getByTestId('scene')).toHaveAttribute('data-max-zoom');
}

// An enlarged card fills the screen, which CI's software WebGL renders slowly at the phone's full
// pixel density (starving the tests running alongside); the gestures don't depend on it.
test.describe('pinch zoom', () => {
  test.use({ deviceScaleFactor: 1 });

  test('a pinch enlarges the card only as far as its text fits, and pinching back shrinks it', async ({ page }) => {
    test.slow();
    // A word whose example sentence is wide, so on a phone the zoom stops before the 1.8× maximum.
    await page.goto('/word/najm');
    await sceneSettled(page);
    const { width, height } = page.viewportSize()!;
    const scene = page.getByTestId('scene');
    const fit = Number(await scene.getAttribute('data-max-zoom'));
    expect(fit).toBeGreaterThan(1.2);
    expect(fit).toBeLessThan(1.8);

    // A small spread zooms a little, below the limit.
    await pinch(page, width / 2, height / 2, 100, 110);
    const small = Number(await scene.getAttribute('data-zoom'));
    expect(small).toBeGreaterThan(1.05);
    expect(small).toBeLessThan(fit);
    // Spreading far stops exactly at the limit, and stays there after the fingers lift.
    await pinch(page, width / 2, height / 2, 80, 320);
    await expect(scene).toHaveAttribute('data-zoom', fit.toFixed(2));
    await page.waitForTimeout(300);
    await expect(scene).toHaveAttribute('data-zoom', fit.toFixed(2));
    // Within one gesture, past the limit and partway back: the card shrinks straight away.
    await pinch(page, width / 2, height / 2, 100, 320, 250);
    expect(Number(await scene.getAttribute('data-zoom'))).toBeLessThan(fit - 0.1);
    // The page itself never zoomed, and nothing swiped.
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
    await expect(page.getByTestId('focused-word')).toHaveAttribute('data-slug', 'najm');

    await pinch(page, width / 2, height / 2, 320, 40);
    await expect(scene).not.toHaveAttribute('data-zoom');
    // A swipe still works afterwards.
    await touchSwipe(page, width * 0.25, width * 0.9, height / 2);
    await expect(focused(page)).not.toHaveAttribute('data-slug', 'najm');
  });

  test.describe('on a wider screen', () => {
    // Landscape tablet: the card is height-limited, so it reaches 1.8× and outgrows the screen.
    test.use({ viewport: { width: 1024, height: 768 } });

    test('up/down drags on an enlarged card show its top and bottom, never a swipe', async ({ page }) => {
      test.slow();
      await page.goto('/word/najm');
      await sceneSettled(page);
      const { width, height } = page.viewportSize()!;
      const scene = page.getByTestId('scene');
      await pinch(page, width / 2, height / 2, 80, 320);
      await expect(scene).toHaveAttribute('data-zoom', '1.80');
      await verticalDrag(page, width / 2, height * 0.3, height * 0.8);
      await expect.poll(async () => Number(await scene.getAttribute('data-pan'))).toBeGreaterThan(60);
      await verticalDrag(page, width / 2, height * 0.8, height * 0.1);
      await expect.poll(async () => Number(await scene.getAttribute('data-pan'))).toBeLessThan(-60);
      await expect(page.getByTestId('focused-word')).toHaveAttribute('data-slug', 'najm');
      await expect(scene).toHaveAttribute('data-zoom', '1.80');
    });
  });
});

test.describe('windows in the iPhone app', () => {
  test.use({ viewport: { width: 402, height: 874 } });

  async function openSignIn(page: Page, app: boolean) {
    await page.addInitScript((app) => {
      // What Capacitor's bridge adds inside the app (src/lib/nativeApp.ts); the accounts mock, for Sign in.
      if (app) Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
      Object.assign(window, { __DURAR_MOCK__: true, __DURAR_TURNSTILE_SITEKEY__: '' });
    }, app);
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('sign-in').click();
    const box = page.getByRole('dialog');
    await expect(box).toBeVisible();
    await page.waitForTimeout(1000); // the window's rise
    return box;
  }

  test('float clear of the screen’s edges, and fit above the keyboard', async ({ page }) => {
    const box = await openSignIn(page, true);
    const b = (await box.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(12);
    expect(402 - (b.x + b.width)).toBeGreaterThanOrEqual(12);
    expect(874 - (b.y + b.height)).toBeGreaterThanOrEqual(12);
    expect(await box.evaluate((el) => getComputedStyle(el).borderBottomLeftRadius)).toBe('28px');
    // The keyboard opens: the page shrinks to the room above it (the keyboard plugin, capacitor.config.ts).
    await page.setViewportSize({ width: 402, height: 494 });
    await box.getByLabel('Email').focus();
    // (Once the window has settled into the smaller page.)
    await expect.poll(async () => { const k = (await box.boundingBox())!; return k.y + k.height; }).toBeLessThanOrEqual(494 - 12 + 0.5);
    const k = (await box.boundingBox())!;
    expect(k.y).toBeGreaterThanOrEqual(12);
    await expect(box.getByLabel('Email')).toBeInViewport();
    // Compact above the keyboard: no small pearl, and the ✕ stays in sight.
    await expect(box.locator('.modal-pearl')).toBeHidden();
    await expect(box.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
  });

  test('keep their pearly edge on the box when they scroll', async ({ page }) => {
    // The edge was a layer over the box that scrolled with the text, leaving a stray curved line
    // through it (the owner's screenshot, 9 Dec 2026). Now it is the box's border, painted by its background.
    const box = await openSignIn(page, true);
    await page.setViewportSize({ width: 402, height: 380 });
    await expect.poll(() => box.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await box.evaluate((el) => (el.scrollTop = el.scrollHeight));
    const look = await box.evaluate((el) => ({
      layer: getComputedStyle(el, '::before').display,
      background: getComputedStyle(el).backgroundImage,
      clip: getComputedStyle(el).backgroundClip,
    }));
    expect(look.layer).toBe('none');
    expect(look.background).toContain('conic-gradient');
    expect(look.clip.split(',').pop()!.trim()).toBe('border-box');
  });

  test('the website keeps its sheet along the bottom edge', async ({ page }) => {
    const box = await openSignIn(page, false);
    // (Within a pixel, once the window's rise has settled.)
    await expect.poll(async () => (await box.boundingBox())!.x).toBeLessThan(1);
    expect((await box.boundingBox())!.width).toBeGreaterThan(400);
    await expect
      .poll(async () => {
        const b = (await box.boundingBox())!;
        return Math.abs(874 - (b.y + b.height));
      })
      .toBeLessThan(1);
  });
});

test.describe('the card’s transliteration', () => {
  /** How the card's picture drew “habūb”: its font size per 900 of the card's width, and whether outlined. */
  async function drawn(page: Page, app: boolean) {
    await page.addInitScript((app) => {
      if (app) Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
      const seen: { op: string; size: number }[] = [];
      Object.assign(window, { __translit: seen });
      const P = CanvasRenderingContext2D.prototype;
      for (const op of ['fillText', 'strokeText'] as const) {
        const real = P[op];
        P[op] = function (this: CanvasRenderingContext2D, text: string, ...rest: [number, number, number?]) {
          if (text === 'habūb') seen.push({ op, size: (parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)![1]) * 900) / this.canvas.width });
          return real.call(this, text, ...rest);
        };
      }
    }, app);
    await page.goto('/word/habub');
    await waitForScene(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __translit: unknown[] }).__translit.length)).toBeGreaterThan(0);
    return page.evaluate(() => (window as unknown as { __translit: { op: string; size: number }[] }).__translit);
  }

  test('is larger and outlined in the iPhone app, so it reads clearly', async ({ page }) => {
    const draws = await drawn(page, true);
    for (const d of draws) expect(d.size).toBeGreaterThan(52);
    expect(draws.some((d) => d.op === 'strokeText')).toBe(true);
  });

  test('is unchanged on the website', async ({ page }) => {
    const draws = await drawn(page, false);
    for (const d of draws) expect(d.size).toBeLessThan(46);
    expect(draws.some((d) => d.op === 'strokeText')).toBe(false);
  });
});

test.describe('sharp card text in the iPhone app', () => {
  // An iPhone 17 Pro: 3× pixel density (the owner, 9 Dec 2026: "no blur at all" on the card's text).
  test.use({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
  });

  /** The 3D scene's pixels per screen point. */
  const sceneRatio = (page: Page) =>
    page.getByTestId('scene').locator('canvas').evaluate((c: HTMLCanvasElement) => c.width / c.clientWidth);

  test('the scene keeps its sharpness when the app redraws (a new card)', async ({ page }) => {
    await page.goto('/word/najm');
    await sceneSettled(page);
    // Showing another card redraws the page, which used to put the scene back to 1×.
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('focused-word')).not.toHaveAttribute('data-slug', 'najm');
    await page.waitForTimeout(300);
    expect(await sceneRatio(page)).toBeGreaterThanOrEqual(1.5);
  });

  test('a resting card’s text is its own, at full sharpness: no sharp copy fades in over it', async ({ page }) => {
    // The owner, 10 Dec 2026: "the card is changing sharpness ... I want to remove that effect".
    await page.goto('/word/najm');
    await sceneSettled(page);
    await expect(page.locator('.save-anchor')).toHaveAttribute('data-words', /0\./, { timeout: 15000 });
    await page.waitForTimeout(1500);
    expect(await page.locator('.crisp-text').evaluate((c) => (c as HTMLElement).style.opacity)).toBe('0');
    expect(await sceneRatio(page)).toBeGreaterThanOrEqual(2.9);
  });
});

/**
 * Where a word of the resting card's sentences is on screen: its centre as fractions of the card
 * (`data-words` on the card's anchor, e.g. "ar0.2" = example 0's third Arabic word), across the card's
 * box on screen (`data-card`). The resting card faces the camera, so this is close enough to tap.
 */
async function sentenceWordAt(page: Page, word: string) {
  return page.locator('.save-anchor').evaluate((el: HTMLElement, word) => {
    const hit = (el.dataset.words ?? '').split(' ').find((w) => w.startsWith(`${word}@`));
    if (!hit) throw new Error(`no ${word} in ${el.dataset.words}`);
    const [fx, fy] = hit.split('@')[1].split(',').map(Number);
    const [left, top, right, bottom] = el.dataset.card!.split(',').map(Number);
    return { x: left + fx * (right - left), y: top + fy * (bottom - top) };
  }, word);
}

test.describe('word links in the iPhone app', () => {
  // The owner, 9 Dec 2026: a tap on a word of a card's sentence, in the Arabic or the English, lights its
  // counterpart in the other language.
  test.use({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });

  test('a tapped sentence word lights with its counterpart, and goes out on a second tap or a new card', async ({ page }) => {
    test.slow();
    // The voice says each lit word, from its own recording (the owner, 23 Dec 2026): silent stand-ins, 0.1 s long.
    const said: string[] = [];
    await page.route('https://img.durar.space/audio/**', (route) => {
      const url = route.request().url();
      if (url.endsWith('.words.json')) return route.fulfill({ json: { n: 4, t: null }, headers: { 'access-control-allow-origin': '*' } });
      const b = Buffer.alloc(844);
      b.write('RIFF', 0);
      b.writeUInt32LE(836, 4);
      b.write('WAVEfmt ', 8);
      for (const [v, at] of [[16, 16], [8000, 24], [8000, 28], [800, 40]]) b.writeUInt32LE(v, at);
      for (const [v, at] of [[1, 20], [1, 22], [1, 32], [8, 34]]) b.writeUInt16LE(v, at);
      b.write('data', 36);
      b.fill(128, 44);
      return route.fulfill({ body: b, headers: { 'content-type': 'audio/wav' } });
    });
    await page.exposeFunction('__said', (src: string) => said.push(src));
    await page.addInitScript(() => {
      Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
      const real = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
        void (window as unknown as { __said(src: string): void }).__said(this.src.match(/\.w1-\d+\.mp3$/)?.[0] ?? 'other');
        return real.call(this);
      };
    });
    await page.goto('/word/durrah');
    await sceneSettled(page);
    // The card's own text is the only one in the app; its sentence words are ready once mirrored.
    const crisp = page.locator('.save-anchor');
    await expect(crisp).toHaveAttribute('data-words', /0\./, { timeout: 15000 });
    await expect(crisp).toHaveAttribute('data-lit', '');
    // “هذه القصيدة درة الديوان.” — “This poem is the pearl of the whole collection.”
    // درة (the third Arabic word) is “is the pearl”.
    let at = await sentenceWordAt(page, 'ar0.2');
    await page.mouse.click(at.x, at.y);
    await expect(crisp).toHaveAttribute('data-lit', '0|2|2,3,4');
    await expect.poll(() => said).toEqual(['.w1-2.mp3']);
    // “collection.” is الديوان, with “of the whole”.
    at = await sentenceWordAt(page, 'en0.8');
    await page.mouse.click(at.x, at.y);
    await expect(crisp).toHaveAttribute('data-lit', '0|3|5,6,7,8');
    // A tap on the English says the Arabic.
    await expect.poll(() => said).toEqual(['.w1-2.mp3', '.w1-3.mp3']);
    // A second tap on a lit word puts the light out; the card stays put.
    at = await sentenceWordAt(page, 'en0.6');
    await page.mouse.click(at.x, at.y);
    await expect(crisp).toHaveAttribute('data-lit', '');
    await expect(page.getByTestId('focused-word')).toHaveAttribute('data-slug', 'durrah');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(said).toHaveLength(2);
    // Lit, then the next card: the light doesn't follow.
    at = await sentenceWordAt(page, 'ar0.1');
    await page.mouse.click(at.x, at.y);
    await expect(crisp).toHaveAttribute('data-lit', '0|1|1');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('focused-word')).not.toHaveAttribute('data-slug', 'durrah');
    await expect.poll(() => crisp.getAttribute('data-lit'), { timeout: 15000 }).toBe('');
  });

  test('a tap on a sentence word, even with a wobbly finger, leaves the card where it is', async ({ page }) => {
    // The owner, 24 Dec 2026: the card moved on a tap, as if pulled toward the next card.
    test.slow();
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    await page.route('https://img.durar.space/audio/**', (route) => route.abort());
    await page.goto('/word/durrah');
    await sceneSettled(page);
    const crisp = page.locator('.save-anchor');
    await expect(crisp).toHaveAttribute('data-words', /0\./, { timeout: 15000 });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    /** The furthest any side of the card's box gets from where it was, over 2.5 s from now. */
    const furthest = () =>
      page.evaluate(async () => {
        const box = () => document.querySelector<HTMLElement>('.save-anchor')!.dataset.card!.split(',').map(Number);
        const from = box();
        let most = 0;
        for (const end = performance.now() + 2500; performance.now() < end; await new Promise(requestAnimationFrame))
          most = Math.max(most, ...box().map((v, i) => Math.abs(v - from[i])));
        return most;
      });
    const calm = await furthest();
    for (const word of ['ar0.0', 'ar0.3']) {
      const at = await sentenceWordAt(page, word);
      const moved = furthest();
      await touch('touchStart', at);
      await touch('touchMove', { x: at.x + 6, y: at.y + 2 });
      await touch('touchMove', { x: at.x + 12, y: at.y + 3 });
      await page.waitForTimeout(80);
      await touch('touchEnd');
      expect(await moved, `${word} (untouched: ${calm})`).toBeLessThan(calm + 3);
      await expect(crisp).toHaveAttribute('data-lit', new RegExp(`^0\\|${word.slice(-1)}\\|`));
    }
  });

  test('while the sentence is read aloud, each word lights in turn with its counterpart, then the light goes out', async ({ page }) => {
    test.slow();
    // The audio host, faked: a minute of silence, and word timings for the 4 Arabic words, القصيدة without
    // its own (as Polly does for a word with the article: it starts halfway, at 600 ms). The clock the
    // light follows (the audio's currentTime) is set by the test, step by step: here the 3D scene is drawn
    // in software and the page can freeze for seconds, so real time would skip words.
    const wav = (seconds: number) => {
      const n = Math.round(8000 * seconds);
      const b = Buffer.alloc(44 + n * 2);
      b.write('RIFF', 0);
      b.writeUInt32LE(36 + n * 2, 4);
      b.write('WAVEfmt ', 8);
      b.writeUInt32LE(16, 16);
      b.writeUInt16LE(1, 20);
      b.writeUInt16LE(1, 22);
      b.writeUInt32LE(8000, 24);
      b.writeUInt32LE(16000, 28);
      b.writeUInt16LE(2, 32);
      b.writeUInt16LE(16, 34);
      b.write('data', 36);
      b.writeUInt32LE(n * 2, 40);
      return b;
    };
    await page.route('https://img.durar.space/audio/**', (route) =>
      route.request().url().endsWith('.words.json')
        ? route.fulfill({ json: { n: 4, t: [0, null, 1200, 1800] }, headers: { 'access-control-allow-origin': '*' } })
        : route.fulfill({ body: wav(60), headers: { 'content-type': 'audio/wav' } }),
    );
    await page.addInitScript(() => {
      Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
      const w = window as unknown as { __t?: number };
      const real = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime')!;
      Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
        get(this: HTMLMediaElement) {
          return w.__t ?? real.get!.call(this);
        },
        set(this: HTMLMediaElement, v: number) {
          real.set!.call(this, v);
        },
      });
    });
    const at = (seconds: number) => page.evaluate((t) => Object.assign(window, { __t: t }), seconds);
    await page.goto('/word/durrah');
    await sceneSettled(page);
    // The card's own text is the only one in the app; its sentence words are ready once mirrored.
    const crisp = page.locator('.save-anchor');
    await expect(crisp).toHaveAttribute('data-words', /0\./, { timeout: 15000 });
    // On phones the sentence's speaker shows once something has played: the word first.
    await page.getByTestId('speak-word').first().tap();
    await at(0);
    const sentence = page.getByTestId('speak-sentence').first();
    await sentence.tap();
    await expect(sentence).toHaveAttribute('data-state', 'playing');
    // “هذه القصيدة درة الديوان.”: هذه = This, القصيدة = poem, درة = is the pearl, الديوان = of the whole collection.
    const steps: [number, string][] = [
      [0, '0|0|0'],
      [0.7, '0|1|1'],
      [1.3, '0|2|2,3,4'],
      [2, '0|3|5,6,7,8'],
    ];
    for (const [t, lit] of steps) {
      await at(t);
      await expect.poll(() => crisp.getAttribute('data-lit'), { timeout: 15000 }).toBe(lit);
    }
    // Stopped (a second tap on its speaker; an ended sentence is the same), the light goes out.
    await sentence.tap();
    await expect.poll(() => crisp.getAttribute('data-lit'), { timeout: 15000 }).toBe('');
  });

  test('the website’s card has no word links', async ({ page }) => {
    await page.goto('/word/durrah');
    await sceneSettled(page);
    const crisp = page.locator('.crisp-text');
    await expect.poll(() => crisp.evaluate((c) => (c as HTMLElement).style.opacity), { timeout: 15000 }).toBe('1');
    await expect(page.locator('.save-anchor')).not.toHaveAttribute('data-words');
    await expect(page.locator('.save-anchor')).not.toHaveAttribute('data-lit');
  });

  test('a card shows only its first sentence, the one its speaker reads', async ({ page }) => {
    // The owner, 9 Dec 2026: "only keep one ... the one which already has a sound". ghaws has three.
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    await page.goto('/word/ghaws');
    await sceneSettled(page);
    // The card's own text is the only one in the app; its sentence words are ready once mirrored.
    const crisp = page.locator('.save-anchor');
    await expect(crisp).toHaveAttribute('data-words', /0\./, { timeout: 15000 });
    const words = (await crisp.getAttribute('data-words'))!.split(' ');
    expect(words.some((w) => w.startsWith('ar0.')) && words.some((w) => w.startsWith('en0.'))).toBe(true);
    expect(words.filter((w) => !/^(ar|en)0\./.test(w))).toEqual([]);
  });
});

test.describe('choosing a sea in the iPhone app', () => {
  // The owner, 9 Dec 2026: with today's pearl on screen, choosing a sea it leads (the whole sea, or its own
  // topic) left the card where it was, so the choice looked lost until a second sea was chosen.
  test('with today’s pearl on screen, the whole sea brings a new card up; Previous brings the pearl back', async ({ page }) => {
    const pearl = today();
    // The app reopens on the sea chosen last time, with today's pearl first even when it isn't in it.
    const remembered = topics.find((t) => !pearl.topics.includes(t.id))!.id;
    await page.addInitScript((topic) => {
      localStorage.setItem('durar-topic', topic);
      Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
    }, remembered);
    await page.goto('/');
    await waitForScene(page);
    await expect(focused(page)).toHaveAttribute('data-slug', pearl.slug);

    await page.getByTestId('topic-picker').getByRole('button', { name: /Part of the sea/ }).tap();
    await page.getByRole('menuitemradio', { name: 'The whole sea' }).tap();
    await expect(page.getByTestId('topic-picker').getByRole('button', { name: /Part of the sea/ })).toContainText('The whole sea');
    await expect(focused(page)).not.toHaveAttribute('data-slug', pearl.slug);

    await page.getByTestId('btn-previous').tap();
    await expect(focused(page)).toHaveAttribute('data-slug', pearl.slug);
  });
});

test.describe('a sea’s introduction in the iPhone app', () => {
  // The owner, 10 Dec 2026: "Decrease the amount of text here and make it more summerized and poetic ...
  // Translate it to arabic". The website keeps its long introduction (the topic page for search).
  const openFeeling = async (page: Page) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('topic-picker').getByRole('button', { name: /Part of the sea|جزء البحر/ }).tap();
    await page.getByRole('menuitemradio', { name: /Feeling & virtue/ }).tap();
    await page.getByTestId('topic-picker').getByRole('button', { name: /Part of the sea|جزء البحر/ }).tap();
    await page.getByTestId('topic-about').tap();
    return page.getByTestId('topic-intro');
  };

  test('in English: a short, poetic one', async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    const intro = await openFeeling(page);
    await expect(page.getByRole('dialog', { name: 'The many names of love' })).toBeVisible();
    await expect(intro.locator('p')).toHaveCount(2);
  });

  test.describe('on an Arabic phone', () => {
    test.use({ locale: 'ar' });
    test('in Arabic, right to left', async ({ page }) => {
      await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
      const intro = await openFeeling(page);
      const dialog = page.getByRole('dialog', { name: 'للحب أسماء كثيرة' });
      await expect(dialog).toHaveAttribute('dir', 'rtl');
      await expect(intro.locator('p')).toHaveCount(2);
      await expect(dialog.getByRole('button', { name: 'استكشف الكلمات' })).toBeVisible();
    });
  });

  test('the website keeps its long one', async ({ page }) => {
    const intro = await openFeeling(page);
    await expect(page.getByRole('dialog', { name: 'Beautiful Arabic words about longing and love' })).toBeVisible();
    await expect(intro.locator('p')).toHaveCount(4);
  });
});

test.describe('the iPhone app’s menus in Arabic', () => {
  // The owner, 9 Dec 2026: menus, help, “What is Durar?” and sign-in in Arabic; the phone's language
  // first, and a visible ع / EN button (src/lib/uiLang.ts).
  test.use({ locale: 'ar' });
  const app = () => Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
  // Many steps each (two loads of the sea, windows opened and closed): on a busy machine they ran past
  // the usual 45 s, so they get the slow tests' time.
  test.beforeEach(() => test.slow());

  test('an Arabic phone opens them in Arabic; EN switches to English, and the choice is remembered', async ({ page }) => {
    await page.addInitScript(app);
    await page.goto('/');
    await waitForScene(page);
    const button = page.getByTestId('lang-button');
    await expect(button).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('help-button').tap();
    const box = page.getByTestId('help-box');
    await expect(box).toHaveAttribute('dir', 'rtl');
    await expect(box.getByRole('heading')).toHaveText('طريقة الاستخدام');
    await expect(page.getByTestId('about-open')).toHaveText('ما هي دُرَر؟');
    await page.getByTestId('about-open').tap();
    await expect(page.getByRole('dialog', { name: 'ما هي دُرَر؟' })).toHaveAttribute('dir', 'rtl');
    await page.getByRole('button', { name: 'ابدأ الاستكشاف' }).tap();

    await button.tap();
    await expect(button).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('help-button').tap();
    await expect(box.getByRole('heading')).toHaveText('How it works');
    await expect(box).not.toHaveAttribute('dir', 'rtl');
    await page.reload();
    await waitForScene(page);
    await expect(page.getByTestId('lang-button')).toHaveAttribute('aria-checked', 'false');
  });

  test('the walk-through is in Arabic too', async ({ page }) => {
    // The owner, build 2612100649: "The guided tour is still in english even when aravic is selected".
    await page.addInitScript(app);
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('help-button').tap();
    await page.getByTestId('tour-open').tap();
    const bubble = page.getByTestId('tour').getByRole('dialog');
    await expect(bubble).toHaveAttribute('dir', 'rtl');
    await expect(bubble.getByRole('heading')).toContainText('كلمة واحدة، لؤلؤة واحدة');
    await expect(page.getByTestId('tour-next')).toHaveText('التالي');
    await expect(page.getByTestId('tour-skip')).toHaveText('تخطَّ');
    await page.getByTestId('tour-next').tap();
    await expect(bubble.getByRole('heading')).toContainText('انظر إلى حروفها');
  });

  test('the website has no language button and stays in English', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await expect(page.getByTestId('lang-button')).toHaveCount(0);
    await page.getByTestId('help-button').tap();
    await expect(page.getByTestId('help-box').getByRole('heading')).toHaveText('How it works');
  });
});

test.describe('the card’s place in the iPhone app', () => {
  // The owner, 11 Dec 2026, on an iPhone 17 Pro: "i want it to be in the middle of the screen exactly"
  // (from 10 Dec it sat down on the controls); and the note after "I know it" covered its button row.
  test.use({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });

  test('it sits in the middle of the screen, its button row clear of Previous / I know it / Next', async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    await page.goto('/word/nashwah');
    await sceneSettled(page);
    const middle = async () => {
      const [, top, , bottom] = (await page.locator('.save-anchor').getAttribute('data-card'))!.split(',').map(Number);
      return (top + bottom) / 2;
    };
    await expect.poll(middle, { timeout: 15000 }).toBeGreaterThan(874 / 2 - 3);
    expect(await middle()).toBeLessThan(874 / 2 + 3);
    const gap = await page.evaluate(() => {
      const row = document.querySelector('.save-anchor .card-actions')!.getBoundingClientRect();
      return document.querySelector('.controls')!.getBoundingClientRect().top - row.bottom;
    });
    expect(gap).toBeGreaterThan(0);
  });

  test('the note after “I know it” sits under the button row, not over it', async ({ page }) => {
    await page.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    await page.goto('/word/nashwah');
    await sceneSettled(page);
    await page.getByTestId('btn-know').tap();
    await expect(page.getByTestId('btn-undo')).toBeVisible();
    // The next card settles and its row comes back; the note stays below it.
    await expect(page.locator('.save-anchor')).toHaveAttribute('data-visible', 'true', { timeout: 15000 });
    const { rowBottom, noteTop } = await page.evaluate(() => ({
      rowBottom: document.querySelector('.save-anchor .card-actions')!.getBoundingClientRect().bottom,
      noteTop: document.querySelector('.progress-row')!.getBoundingClientRect().top,
    }));
    expect(noteTop).toBeGreaterThanOrEqual(rowBottom);
  });
});
