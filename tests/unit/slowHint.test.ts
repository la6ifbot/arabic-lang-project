import { describe, expect, it } from 'vitest';
import { HINT_AT, parseSlowHint, shouldHint } from '../../src/lib/slowHint';

describe('the app’s “Hold for a slower voice” hint (src/lib/slowHint.ts)', () => {
  it('shows on the 2nd normal tap, and once more 10 taps later', () => {
    expect(HINT_AT).toEqual([2, 12]);
    const at = Array.from({ length: 20 }, (_, i) => i + 1).filter((taps) => shouldHint({ taps, held: false }));
    expect(at).toEqual([2, 12]);
  });

  it('never once a speaker has been held', () => {
    expect(shouldHint({ taps: 2, held: true })).toBe(false);
    expect(shouldHint({ taps: 12, held: true })).toBe(false);
  });

  it('reads what the phone keeps, anything odd as a fresh start', () => {
    expect(parseSlowHint('{"taps":3,"held":true}')).toEqual({ taps: 3, held: true });
    expect(parseSlowHint(null)).toEqual({ taps: 0, held: false });
    expect(parseSlowHint('nope')).toEqual({ taps: 0, held: false });
    expect(parseSlowHint('{"taps":-4}')).toEqual({ taps: 0, held: false });
  });
});
