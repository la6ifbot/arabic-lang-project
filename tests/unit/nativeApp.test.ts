import { expect, test } from 'vitest';
import { isNativeApp, lockAppZoom, markApp } from '../../src/lib/nativeApp';

const win = (protocol: string, capacitor?: boolean) =>
  ({ location: { protocol }, Capacitor: capacitor === undefined ? undefined : { isNativePlatform: () => capacitor } }) as unknown as Window;

test('the iPhone app is recognised by its address or by Capacitor, a browser is not', () => {
  expect(isNativeApp(win('capacitor:'))).toBe(true);
  expect(isNativeApp(win('https:', true))).toBe(true);
  expect(isNativeApp(win('https:'))).toBe(false);
  expect(isNativeApp(win('https:', false))).toBe(false); // Capacitor's web build in a browser
  expect(isNativeApp(win('http:'))).toBe(false);
});

test("the app's page can't zoom; the lock is added once", () => {
  const meta = { content: 'width=device-width, initial-scale=1, viewport-fit=cover' };
  const doc = { querySelector: () => meta } as unknown as Document;
  lockAppZoom(doc);
  lockAppZoom(doc);
  expect(meta.content).toBe('width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no');
  expect(() => lockAppZoom({ querySelector: () => null } as unknown as Document)).not.toThrow();
});

test('the app marks its page for app-only styles', () => {
  const doc = { documentElement: { dataset: {} as DOMStringMap } } as unknown as Document;
  markApp(doc);
  expect(doc.documentElement.dataset.app).toBe('');
});
