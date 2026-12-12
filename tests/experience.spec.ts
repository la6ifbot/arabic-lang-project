import { expect, test } from '@playwright/test';
import { speech } from '../shared/audio';
import { focused, focusedSlug, silentWav, today, trackErrors, waitForScene } from './helpers';

test.describe('immersive scene', () => {
  test('opens on the first pearl with no errors and no scrolling', async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto('/');
    await waitForScene(page);
    // Since Phase 0.3 the home page opens on today's Pearl of the Day.
    await expect(focused(page)).toHaveAttribute('data-slug', today().slug);
    await expect(focused(page).locator('h1')).toHaveText(today().ar);
    await expect(focused(page).locator('h1')).toHaveAttribute('dir', 'rtl');
    const scroll = await page.evaluate(() => ({
      h: document.scrollingElement!.scrollHeight - window.innerHeight,
      w: document.scrollingElement!.scrollWidth - window.innerWidth,
    }));
    expect(scroll).toEqual({ h: 0, w: 0 });
    expect(errors).toEqual([]);
  });

  test('arrow keys: → next, ← previous, ↑ “I know it”', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await expect(page.getByTestId('progress-note')).toHaveAttribute('data-progress', 'ready', { timeout: 20_000 });
    const first = await focusedSlug(page);
    await page.keyboard.press('ArrowRight');
    await expect(focused(page)).not.toHaveAttribute('data-slug', first);
    await expect(page).toHaveURL(/\/word\/[a-z-]+$/);
    const second = await focusedSlug(page);

    await page.keyboard.press('ArrowLeft');
    await expect(focused(page)).toHaveAttribute('data-slug', first);
    await page.keyboard.press('ArrowRight');
    await expect(focused(page)).toHaveAttribute('data-slug', second);

    await page.keyboard.press('ArrowUp');
    await expect(focused(page)).not.toHaveAttribute('data-slug', second);
    await expect(page.getByTestId('progress-status')).toContainText('Marked known');
  });

  test('mouse drag past the threshold swipes; a short drag springs back', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const start = await focusedSlug(page);
    const { width, height } = page.viewportSize()!;

    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 + 40, height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(focused(page)).toHaveAttribute('data-slug', start);

    // Right: the next card. Left: back to the previous one.
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 + 320, height / 2 + 10, { steps: 12 });
    await page.mouse.up();
    await expect(focused(page)).not.toHaveAttribute('data-slug', start);
    await page.mouse.move(width / 2, height / 2);
    await page.mouse.down();
    await page.mouse.move(width / 2 - 320, height / 2 - 10, { steps: 12 });
    await page.mouse.up();
    await expect(focused(page)).toHaveAttribute('data-slug', start);
  });

  test('trackpad horizontal swipe (wheel deltaX) swipes once per gesture', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width / 2, height / 2);
    const order: string[] = [await focusedSlug(page)];
    // Fingers moving right → negative deltaX → the next card; followed by a momentum tail.
    await page.mouse.wheel(-200, 0);
    await page.waitForTimeout(100);
    order.push(await focusedSlug(page));
    expect(order[1]).not.toBe(order[0]);
    // The momentum tail right after the commit must not trigger a second swipe.
    for (let i = 0; i < 3; i++) await page.mouse.wheel(-60, 0);
    await page.waitForTimeout(300);
    expect(await focusedSlug(page)).toBe(order[1]);
    // Fingers moving left: back to the previous card.
    await page.waitForTimeout(500);
    await page.mouse.wheel(200, 0);
    await expect.poll(() => focusedSlug(page)).toBe(order[0]);
  });

  test('on-screen controls are keyboard reachable buttons: Previous, I know it, Next', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const start = await focusedSlug(page);
    await expect(page.getByRole('button', { name: 'Previous word' })).toBeDisabled();
    await page.getByTestId('btn-next').focus();
    await page.keyboard.press('Enter');
    await expect(focused(page)).not.toHaveAttribute('data-slug', start);
    await expect(page.getByRole('button', { name: /^I know it/ })).toBeVisible();
    // Each points the way its card goes: Previous on the left, Next on the right, I know it between.
    const x = async (id: string) => (await page.getByTestId(id).boundingBox())!.x;
    expect(await x('btn-previous')).toBeLessThan(await x('btn-know'));
    expect(await x('btn-know')).toBeLessThan(await x('btn-next'));
    await page.getByRole('button', { name: 'Previous word' }).click();
    await expect(focused(page)).toHaveAttribute('data-slug', start);
  });
});

test.describe('search', () => {
  test('English query autocompletes and surfaces the card', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const box = page.getByRole('combobox');
    await box.fill('sea');
    const option = page.getByRole('option').first();
    await expect(option).toContainText('baḥr');
    await box.press('Enter');
    await expect(focused(page)).toHaveAttribute('data-slug', 'bahr');
    await expect(page).toHaveURL(/\/word\/bahr$/);
    await expect(page).toHaveTitle(/baḥr/);
    await expect(page.getByRole('listbox')).toHaveCount(0);
  });

  test('Arabic query ignores diacritics and hamza variants', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const box = page.getByRole('combobox');
    await box.fill('امل');
    await expect(page.getByRole('option').first()).toContainText('amal');
    await box.fill('الحنين');
    await expect(page.getByRole('option').first()).toContainText('ḥanīn');
  });

  test('transliteration, keyboard navigation and “/” shortcut', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.keyboard.press('/');
    await expect(page.getByRole('combobox')).toBeFocused();
    await page.keyboard.type('sa');
    await expect(page.getByRole('option').nth(1)).toBeVisible();
    await page.keyboard.press('ArrowDown');
    const second = page.getByRole('option').nth(1);
    await expect(second).toHaveAttribute('aria-selected', 'true');
    const text = await second.locator('.search-tr').textContent();
    await page.keyboard.press('Enter');
    await expect(focused(page).locator('p').first()).toHaveText(text!);
  });

  test('clicking a suggestion works and arrow keys in the box do not swipe', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByRole('combobox').fill('rain');
    await page.keyboard.press('ArrowRight');
    await expect(focused(page)).toHaveAttribute('data-slug', today().slug);
    await page.getByRole('option', { name: /ghayth/ }).click();
    await expect(focused(page)).toHaveAttribute('data-slug', 'ghayth');
  });

  test('an unknown word shows a gentle empty state', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('combobox').fill('zzzz');
    await expect(page.getByText(/no pearl by that name/i)).toBeVisible();
  });
});

test.describe('routes & SEO', () => {
  test('deep link opens that word', async ({ page }) => {
    await page.goto('/word/tarab');
    await waitForScene(page);
    await expect(focused(page)).toHaveAttribute('data-slug', 'tarab');
    await expect(page).toHaveTitle(/ṭarab/);
  });

  test('word pages are prerendered with meta tags and content', async ({ request }) => {
    const html = await (await request.get('/word/hanin')).text();
    expect(html).toContain('<title>Longing in Arabic: حَنِين (ḥanīn), meaning, pronunciation and how to write it | Durar</title>');
    expect(html).toMatch(/<meta property="og:title" content="Longing in Arabic: حَنِين/);
    expect(html).toMatch(/<meta name="twitter:card" content="summary(_large_image)?"/);
    expect(html).toContain('يملؤني الحنين إلى بيت جدي.');
  });

  test('word pages read as a page: meanings, examples, pronunciation, letters and topics (decision 12)', async ({ request }) => {
    const html = await (await request.get('/word/durrah')).text();
    const article = html.match(/<article id="seo-word"[\s\S]*?<\/article>/)![0];
    expect(article).toMatch(/<h1>Pearl in Arabic: <span lang="ar" dir="rtl">دُرَّة<\/span> \(durrah\)<\/h1>/);
    for (const h of ['Meaning', 'Example', 'Pronunciation', 'How to write it', 'Topic']) expect(article).toMatch(new RegExp(`<h2>${h}s?</h2>`));
    expect(article).toContain('in 2 syllables: dur · rah');
    expect(article).toContain('is written with 3 letters, from right to left. None of its letters join the next one.');
    expect(article).toContain('said twice (it carries a shadda)');
    expect(article).toMatch(/<audio controls preload="none" src="https:\/\/img\.durar\.space\/audio\/zayd\/[0-9a-f]{12}\.mp3">/);
    expect(article).toContain('href="/sea/');
  });

  test('word pages carry the term, breadcrumbs and the recording as structured data, and no FAQ (decision 14)', async ({ request }) => {
    const html = await (await request.get('/word/misk')).text();
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]);
    const byType = Object.fromEntries(ld['@graph'].map((n: { '@type': string }) => [n['@type'], n]));
    expect(Object.keys(byType).sort()).toEqual(['AudioObject', 'BreadcrumbList', 'DefinedTerm']);
    expect(byType.DefinedTerm).toMatchObject({ '@id': 'https://durar.example/word/misk#term', name: 'مِسْك', alternateName: 'misk' });
    expect(byType.BreadcrumbList.itemListElement.map((i: { name: string }) => i.name)).toEqual(['Durar', 'Flowers & scent', 'Musk · مِسْك']);
    expect(byType.BreadcrumbList.itemListElement[1].item).toBe('https://durar.example/sea/flowers');
    expect(byType.AudioObject).toMatchObject({ encodingFormat: 'audio/mpeg', about: { '@id': 'https://durar.example/word/misk#term' } });
    expect(html).not.toContain('FAQPage');
  });

  test('the live page keeps the title, and how to say and write the focused word, for search engines', async ({ page }) => {
    await page.goto('/word/durrah');
    await waitForScene(page);
    await expect(page).toHaveTitle('Pearl in Arabic: دُرَّة (durrah), meaning, pronunciation and how to write it | Durar');
    const facts = page.getByTestId('word-facts');
    await expect(facts).toHaveAttribute('data-slug', 'durrah');
    await expect(facts).toContainText('in 2 syllables: dur · rah');
    await expect(facts).toContainText('is written with 3 letters');
    // Not read aloud on every swipe, and nothing in it can take focus (it isn't visible).
    await expect(facts).not.toHaveAttribute('aria-live', /.+/);
    await expect(facts.locator('a, audio, button')).toHaveCount(0);
    // It follows the card.
    await page.keyboard.press('ArrowRight');
    await expect(facts).not.toHaveAttribute('data-slug', 'durrah');
    await expect(facts).toHaveAttribute('data-slug', (await focused(page).getAttribute('data-slug'))!);
  });

  test('home page links every word for crawlers', async ({ request }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('href="/word/bahr"');
    expect((html.match(/href="\/word\//g) ?? []).length).toBeGreaterThanOrEqual(100);
  });
});

test.describe('fallbacks & accessibility', () => {
  test('text-only view toggles on and off and still swipes', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await page.getByTestId('mode-toggle').click();
    await expect(page.getByTestId('text-view')).toBeVisible();
    await expect(page.getByTestId('html-card').locator('h2')).toHaveText(today().ar);
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('html-card').locator('h2')).not.toHaveText(today().ar);
    await page.getByTestId('mode-toggle').click();
    await expect(page.locator('[data-testid=scene] canvas')).toBeVisible();
  });

  test('the “?” opens How it works, and “What is Durar?” opens the About window', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    const help = page.getByRole('button', { name: 'How it works' });
    await expect(page.getByTestId('help-box')).toBeHidden();
    await help.click();
    await expect(help).toHaveAttribute('aria-expanded', 'true');
    const how = page.getByRole('region', { name: 'How it works' });
    await expect(how).toContainText('Swipe right or press → for the next word');
    await expect(how).toContainText('Swipe left or press ← to go back');
    await expect(how).toContainText('Swipe up or press ↑ when you know the word');
    await expect(how).not.toContainText(/still learning/i);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('help-box')).toBeHidden();
    await expect(help).toBeFocused();

    await help.click();
    await page.getByRole('button', { name: 'What is Durar?' }).click();
    const about = page.getByRole('dialog', { name: 'What is Durar?' });
    await expect(about).toContainText('means “pearls”');
    await about.getByRole('button', { name: 'Start exploring' }).click();
    await expect(about).toBeHidden();
  });

  test.describe('a first visit', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('starts the walk-through by itself once; then “How it works” only from the “?”', async ({ page }) => {
      await page.goto('/');
      await waitForScene(page);
      const tour = page.getByTestId('tour');
      await expect(tour).toBeVisible();
      await expect(page.getByTestId('help-box')).toBeHidden();
      await expect(page.getByRole('dialog', { name: /One word, one pearl/ })).toBeVisible();
      await expect(page.getByTestId('tour-next')).toBeFocused();
      // While it runs, the arrow keys step through it instead of swiping.
      const before = await focusedSlug(page);
      await page.keyboard.press('ArrowRight');
      await expect(tour).toHaveAttribute('data-step', 'word');
      await page.getByTestId('tour-back').click();
      await expect(tour).toHaveAttribute('data-step', 'card');
      for (const step of ['word', 'swipe', 'buttons', 'topics']) {
        await page.getByTestId('tour-next').click();
        await expect(tour).toHaveAttribute('data-step', step);
        // The walk-through explains the new gestures, and points out Previous and Hard words.
        if (step === 'swipe') {
          await expect(tour).toContainText('Swipe right for the next word and left to go back');
          await expect(tour).toContainText('Swipe it up');
          await expect(tour).toContainText('Previous');
          await expect(tour).not.toContainText(/still learning/i);
        }
        if (step === 'buttons') await expect(tour).toContainText('Hard words');
      }
      await expect(page.getByTestId('tour-next')).toHaveText('Start');
      await page.getByTestId('tour-next').click();
      await expect(tour).toHaveCount(0);
      expect(await focusedSlug(page)).toBe(before);
      // Afterwards the sea works as usual.
      await page.keyboard.press('ArrowRight');
      await expect.poll(() => focusedSlug(page)).not.toBe(before);

      await page.reload();
      await waitForScene(page);
      await page.waitForTimeout(500);
      await expect(tour).toHaveCount(0);
      await expect(page.getByTestId('help-box')).toBeHidden();
      await page.getByRole('button', { name: 'How it works' }).click();
      await expect(page.getByTestId('help-box')).toBeVisible();
      await page.getByTestId('tour-open').click();
      await expect(tour).toBeVisible();
      await page.getByTestId('tour-skip').click();
      await expect(tour).toHaveCount(0);
    });

    test('never covers a shared word: the “?” glows, and the box opens on the next visit', async ({ page }) => {
      await page.goto('/word/bahr');
      await waitForScene(page);
      await page.waitForTimeout(500);
      await expect(page.getByTestId('help-box')).toBeHidden();
      await expect(focused(page)).toHaveAttribute('data-slug', 'bahr');
      await expect(page.getByTestId('help-button')).toHaveAttribute('data-hint', 'true');

      await page.goto('/');
      await waitForScene(page);
      await expect(page.getByTestId('tour')).toBeVisible();
    });

    test('stays closed when arriving from an email link', async ({ page }) => {
      await page.goto('/?durar=verify&error=access_denied&error_description=Email+link+is+invalid+or+has+expired');
      await page.waitForTimeout(2500);
      await expect(page.getByTestId('help-box')).toBeHidden();
      await expect(page.getByTestId('tour')).toHaveCount(0);
    });
  });

  test('the book under the card explains the hard words of its sentence', async ({ page }) => {
    await page.goto('/word/nasim');
    await waitForScene(page);
    await page.getByTestId('words-button').click();
    const dialog = page.getByRole('dialog', { name: 'Hard words' });
    await expect(dialog).toContainText('عَلِيل');
    await expect(dialog).toContainText('mild, gentle');
    await expect(dialog).toContainText('Hans Wehr');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.keyboard.press('w');
    await expect(dialog).toBeVisible();
    // The website marks nothing in the sentence (the iPhone app does, below).
    await expect(dialog.locator('mark')).toHaveCount(0);
  });

  test('in the iPhone app it is Words to learn: one easy word marked in each sentence, with the translation', async ({ browser }) => {
    const context = await browser.newContext();
    // What Capacitor's bridge adds inside the iPhone app (src/lib/nativeApp.ts).
    await context.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    const page = await context.newPage();
    await page.goto('/word/ghaws');
    await waitForScene(page);
    await expect(page.getByTestId('words-button')).toContainText('Words to learn');
    await page.getByTestId('words-button').click();
    const dialog = page.getByRole('dialog', { name: 'Words to learn' });
    // No intro line any more (the owner, 9 Dec 2026): the word comes first, then its sentence.
    await expect(dialog).not.toContainText('everyday');
    // ghaws has three sentences: one marked word in each (src/data/learn.json).
    await expect(dialog.locator('mark.learn-mark')).toHaveText(['أهل', 'الكتب', 'صدفاتي']);
    await expect(dialog.locator('.learn-word')).toHaveCount(3);
    await expect(dialog.locator('.learn-meaning').first()).toHaveText('family; people (of a place)');
    await expect(dialog.locator('.learn-source')).toHaveText('Meanings from Hans Wehr’s dictionary');
    await expect(dialog).toContainText('Diving for pearls was once the trade of the people of the Gulf.');
    await context.close();
  });

  test('in the iPhone app each word to learn says how it sounds: English letters, and a speaker', async ({ browser }) => {
    // The owner, 9 Dec 2026: "needs to have a way to pronounce" each word. The audio host is faked.
    const context = await browser.newContext();
    const asked: string[] = [];
    await context.route('https://img.durar.space/audio/**', (route) => {
      asked.push(new URL(route.request().url()).pathname.slice(1));
      return route.fulfill({ body: silentWav(1), headers: { 'content-type': 'audio/wav' } });
    });
    await context.addInitScript(() => Object.assign(window, { Capacitor: { isNativePlatform: () => true } }));
    const page = await context.newPage();
    await page.goto('/word/ghaws');
    await waitForScene(page);
    await page.getByTestId('words-button').click();
    const dialog = page.getByRole('dialog', { name: 'Words to learn' });
    // أَهْل, كِتَاب, صَدَفَة
    await expect(dialog.getByTestId('learn-say')).toHaveText(['ahl', 'kitāb', 'ṣadafah']);
    const speakers = dialog.getByTestId('speak-learn');
    await expect(speakers).toHaveCount(3);
    await expect(speakers.first()).toHaveAccessibleName('Play the word أَهْل');
    await speakers.first().click();
    await expect(speakers.first()).toHaveAttribute('data-state', /loading|playing/);
    // The button shows "loading" before the browser asks for the file: wait for the request.
    await expect.poll(() => asked).toContain(speech({ ar: 'أَهْل' }).key);
    await context.close();
  });

  test('Previous (and Backspace) brings the last word back', async ({ page }) => {
    await page.goto('/');
    await waitForScene(page);
    await expect(page.getByTestId('btn-previous')).toBeDisabled();
    await expect(page.getByTestId('btn-previous')).toHaveText(/Previous/);
    const first = await focusedSlug(page);
    await page.getByTestId('btn-next').click();
    await expect.poll(() => focusedSlug(page)).not.toBe(first);
    const second = await focusedSlug(page);
    await page.getByTestId('btn-know').click();
    await expect.poll(() => focusedSlug(page)).not.toBe(second);
    await page.keyboard.press('Backspace');
    await expect.poll(() => focusedSlug(page)).toBe(second);
    await page.getByTestId('btn-previous').click();
    await expect.poll(() => focusedSlug(page)).toBe(first);
    await expect(page.getByTestId('btn-previous')).toBeDisabled();
  });

  test('the live region announces the focused word', async ({ page }) => {
    await page.goto('/');
    const region = focused(page);
    await expect(region).toHaveAttribute('aria-live', 'polite');
    await expect(region.locator('[lang=ar]').first()).toBeAttached();
  });
});
