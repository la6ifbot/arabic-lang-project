import { beforeEach, describe, expect, it } from 'vitest';
import { goodMoment, noteOpen, shouldAsk, type ReviewState } from '../../src/lib/reviewPrompt';

describe('when the app asks for a rating (src/lib/reviewPrompt.ts)', () => {
  const base: ReviewState = { first: '2026-12-01', days: ['2026-12-01'], built: 0 };

  it('not in the first two days, whatever happened', () => {
    expect(shouldAsk({ ...base, days: ['2026-12-01', '2026-12-02'], built: 9 }, '2026-12-02', '1.0')).toBe(false);
  });

  it('after 4 days of use, or 3 words built', () => {
    expect(shouldAsk({ ...base, days: ['2026-12-01', '2026-12-03', '2026-12-05'] }, '2026-12-05', '1.0')).toBe(false);
    expect(shouldAsk({ ...base, days: ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-06'] }, '2026-12-06', '1.0')).toBe(true);
    expect(shouldAsk({ ...base, built: 3 }, '2026-12-04', '1.0')).toBe(true);
  });

  it('once per app version', () => {
    const ready: ReviewState = { ...base, built: 5, asked: '1.0' };
    expect(shouldAsk(ready, '2026-12-20', '1.0')).toBe(false);
    expect(shouldAsk(ready, '2026-12-20', '1.1')).toBe(true);
  });

  describe('what it keeps on the phone', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      Object.assign(globalThis, {
        localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
      });
    });

    it('each day once, and every word built', async () => {
      noteOpen(new Date(2026, 11, 1, 9));
      noteOpen(new Date(2026, 11, 1, 20));
      noteOpen(new Date(2026, 11, 3, 8));
      await goodMoment('built', new Date(2026, 11, 3, 8));
      await goodMoment('known', new Date(2026, 11, 3, 9));
      const s = JSON.parse(store.get('durar-review')!) as ReviewState;
      expect(s).toEqual({ first: '2026-12-01', days: ['2026-12-01', '2026-12-03'], built: 1 });
    });
  });
});
