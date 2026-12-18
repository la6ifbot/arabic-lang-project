import { afterEach, describe, expect, test, vi } from 'vitest';
import { topicSlugs } from '../../src/lib/topics';
import { searchWords, WORD_BY_SLUG } from '../../src/lib/words';

// The owner, on cards in the iPhone app: زَبَرْجَد (9 Dec 2026, “Remove this word.”) and طَرْخُون (18 Dec 2026,
// “Remove طرخون”). The app leaves them out of its cards and search; the website, the email and the Pearl of
// the Day schedule keep them.
describe('words the iPhone app leaves out', () => {
  afterEach(() => vi.unstubAllGlobals());
  const topics = WORD_BY_SLUG.get('zabarjad')!.topics;

  test('zabarjad is in no deck and no search result in the app', () => {
    vi.stubGlobal('window', { location: { protocol: 'capacitor:' } });
    expect(topicSlugs(null)).not.toContain('zabarjad');
    for (const t of topics) expect(topicSlugs(t)).not.toContain('zabarjad');
    expect(searchWords('zabarjad')).toEqual([]);
    expect(searchWords('زبرجد')).toEqual([]);
    expect(topicSlugs(null)).not.toContain('tarkhun');
    for (const t of WORD_BY_SLUG.get('tarkhun')!.topics) expect(topicSlugs(t)).not.toContain('tarkhun');
    expect(searchWords('tarragon')).toEqual([]);
    expect(searchWords('طرخون')).toEqual([]);
    // Every other word is still there.
    expect(topicSlugs(null)).toHaveLength(WORD_BY_SLUG.size - 2);
  });

  test('the website keeps it', () => {
    vi.stubGlobal('window', { location: { protocol: 'https:' } });
    expect(topicSlugs(null)).toContain('zabarjad');
    for (const t of topics) expect(topicSlugs(t)).toContain('zabarjad');
    expect(searchWords('zabarjad')[0].slug).toBe('zabarjad');
    expect(topicSlugs(null)).toContain('tarkhun');
    expect(searchWords('طرخون')[0].slug).toBe('tarkhun');
  });
});
