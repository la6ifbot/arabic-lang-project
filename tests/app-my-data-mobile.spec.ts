import { expect, seed, test } from './accounts';
import { waitForScene } from './helpers';

const SAVED = [{ slug: 'bahr', savedAt: '2026-09-01T10:00:00.000Z' }];

// The owner, 15 Dec 2026: "How does the button Download my data work? When I press it, nothing happens". The
// app's web view can't download, so the file goes to iOS's share sheet ("Save to Files").
test('in the app, Download my data hands a JSON file to the share sheet', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { Capacitor: { isNativePlatform: () => true } });
    // The share sheet: in a browser the plugin falls back to navigator.share, recorded here.
    Object.assign(navigator, {
      share: async () => {
        (window as unknown as { __shared: number }).__shared = ((window as unknown as { __shared?: number }).__shared ?? 0) + 1;
      },
    });
  });
  await seed(page, { signedIn: true, saved: SAVED });
  await page.goto('/');
  await waitForScene(page);
  await page.getByTestId('account-button').tap();
  await page.getByTestId('download-my-data').tap();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared?: number }).__shared ?? 0)).toBe(1);

  // The file it handed over: written by the Filesystem plugin (in a browser, its stand-in keeps files in
  // IndexedDB "Disc", under /CACHE/<name>).
  const file = await page.evaluate(
    () =>
      new Promise<{ path: string; content: string } | undefined>((resolve, reject) => {
        const open = indexedDB.open('Disc');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('FileStorage').objectStore('FileStorage').getAll();
          all.onsuccess = () => resolve((all.result as { path: string; content: string }[]).find((f) => f.path.startsWith('/CACHE/durar-my-data-')));
        };
      }),
  );
  expect(file?.path).toMatch(/^\/CACHE\/durar-my-data-\d{4}-\d{2}-\d{2}\.json$/);
  const data = JSON.parse(file!.content);
  expect(data.saved_pearls).toEqual([{ word: 'bahr', saved_at: SAVED[0].savedAt }]);
  expect(data.exported_at).toMatch(/^\d{4}-/);
});
