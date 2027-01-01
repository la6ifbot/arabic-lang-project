// When the iPhone app's reminders come, and each one's word (src/lib/dailyReminder.ts schedules them).
import { pearlOfTheDay } from '../../shared/pearlOfTheDay';
import { WORDS } from './words';

/** How many days ahead are scheduled (iOS keeps at most 64 waiting); renewed at every start. */
export const DAYS = 30;

/** The next `days` reminders from `now`, at `time` each day, with the word of that moment. */
export function reminderTimes(now: Date, time: string, days = DAYS): { at: Date; slug: string }[] {
  const [h, m] = time.split(':').map(Number);
  const out: { at: Date; slug: string }[] = [];
  const first = new Date(now);
  first.setHours(h, m, 0, 0);
  if (first <= now) first.setDate(first.getDate() + 1);
  for (let i = 0; i < days; i++) {
    const at = new Date(first);
    at.setDate(first.getDate() + i);
    out.push({ at, slug: pearlOfTheDay(WORDS, at).slug });
  }
  return out;
}
