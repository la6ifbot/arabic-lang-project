import { afterEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Light: 'LIGHT' },
  NotificationType: { Success: 'SUCCESS' },
  Haptics: {
    impact: async ({ style }: { style: string }) => void calls.push(`impact ${style}`),
    notification: async ({ type }: { type: string }) => void calls.push(`notification ${type}`),
  },
}));

// A stand-in for the store's two fields the taps follow (src/state/store.ts sets them in next,
// previous and know).
type Fields = { known: { slug: string; at: number } | null; turn: { slug: string; dir: 1 | -1; at: number } | null };
const { create } = await import('zustand');
const useDurar = create<Fields>(() => ({ known: null, turn: null }));
const { startHaptics } = await import('../../src/lib/haptics');
let n = 0;
const next = () => useDurar.setState({ turn: { slug: `w${++n}`, dir: 1, at: n } });
const previous = () => useDurar.setState({ turn: { slug: `w${++n}`, dir: -1, at: n } });
const know = () => useDurar.setState({ known: { slug: `w${++n}`, at: n }, turn: null });
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('haptics (src/lib/haptics.ts)', () => {
  let stop = () => {};
  afterEach(() => {
    stop();
    calls.length = 0;
  });

  it('in the app: a light tap when a card turns, a success tap for “I know it”', async () => {
    stop = startHaptics(useDurar, true);
    next();
    await settle();
    expect(calls).toEqual(['impact LIGHT']);
    previous();
    await settle();
    expect(calls).toEqual(['impact LIGHT', 'impact LIGHT']);
    know();
    await settle();
    expect(calls).toEqual(['impact LIGHT', 'impact LIGHT', 'notification SUCCESS']);
  });

  it('on the website: nothing', async () => {
    stop = startHaptics(useDurar, false);
    next();
    know();
    await settle();
    expect(calls).toEqual([]);
  });
});
