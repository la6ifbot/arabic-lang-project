import { describe, expect, it } from 'vitest';
import { pearlOfTheDay } from '../../shared/pearlOfTheDay';
import { reminderTimes } from '../../src/lib/dailyReminder';
import { WORDS } from '../../src/lib/words';

describe('the app’s daily reminder (src/lib/dailyReminder.ts)', () => {
  it('one a day at the chosen time, from the next one, each with that moment’s Pearl of the Day', () => {
    const now = new Date(2026, 11, 11, 9, 30); // 11 Dec 2026, 09:30 on the phone
    const times = reminderTimes(now, '08:00', 5);
    expect(times).toHaveLength(5);
    // 08:00 has passed today: the first is tomorrow.
    expect(times[0].at).toEqual(new Date(2026, 11, 12, 8, 0));
    times.forEach(({ at, slug }, i) => {
      expect(at).toEqual(new Date(2026, 11, 12 + i, 8, 0));
      expect(slug).toBe(pearlOfTheDay(WORDS, at).slug);
    });
  });

  it('today’s, when the time is still to come', () => {
    const now = new Date(2026, 11, 11, 6, 0);
    expect(reminderTimes(now, '20:15', 1)[0].at).toEqual(new Date(2026, 11, 11, 20, 15));
  });
});
