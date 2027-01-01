// The iPhone app's daily reminder: a notification with the Pearl of the Day at a time the user chooses
// (the owner, 11 Dec 2026: "send a notification daily from the time that user choose ... about the word of
// the day"). Off until turned on in the "?" menu (src/ui/HelpBox.tsx). Nothing leaves the phone: the
// app knows the coming days' words (shared/pearlOfTheDay.ts), so it schedules the next DAYS reminders on
// the phone itself, each with its day's word and what waits in the journey (src/journey/), and again at every start and every change of setting.
// A tap opens that word. Capacitor's notification plugin loads only inside the real app.
import { waiting } from '../journey/logic';
import { ALL, useJourney } from '../journey/state';
import { useProgress } from '../state/progress';
import { tNow, useUiLang } from './uiLang';
import { readReminder, REMINDER_KEY, type ReminderSetting } from './reminderSetting';
import { DAYS, reminderTimes } from './reminderTimes';
import { WORD_BY_SLUG } from './words';

/** The reminders' ids, so only these are ever cancelled. */
const FIRST_ID = 7000;

/** What is waiting in the journey (src/journey/) at that reminder; nothing before a goal is chosen. */
function waitingLine(at: Date, now: Date): string {
  const { goal } = useJourney.getState();
  const w = goal && waiting(useProgress.getState().map, ALL, goal, at, now);
  if (!w) return '';
  return w.kind === 'back'
    ? tNow(`${w.n === 1 ? '1 word you learned is' : `${w.n} words you learned are`} back today.`, `كلمات تعلّمتها تعود إليك اليوم: ${w.n}`)
    : tNow(`${w.n === 1 ? '1 pearl is' : `${w.n} pearls are`} waiting for you today.`, `لآلئ جديدة بانتظارك اليوم: ${w.n}`);
}

const inRealApp = () => typeof window !== 'undefined' && window.location.protocol === 'capacitor:';
const plugin = () => import('@capacitor/local-notifications').then((m) => m.LocalNotifications);

/** Cancels this app's waiting reminders and, if on, schedules the next DAYS in the menus' language. */
async function reschedule(setting: ReminderSetting) {
  if (!inRealApp()) return;
  const LN = await plugin();
  const ids = Array.from({ length: DAYS + 10 }, (_, i) => ({
    id: FIRST_ID + i,
  }));
  await LN.cancel({ notifications: ids }).catch(() => {});
  if (!setting.on || (await LN.checkPermissions()).display !== 'granted') return;
  const now = new Date();
  const title = tNow('Pearl of the Day', 'دُرَّةُ اليَوْم');
  await LN.schedule({
    notifications: reminderTimes(now, setting.time).map(({ at, slug }, i) => {
      const w = WORD_BY_SLUG.get(slug)!;
      return {
        id: FIRST_ID + i,
        title,
        body: [`${w.ar} · ${w.translit} · ${w.meanings[0]}`, waitingLine(at, now)].filter(Boolean).join('\n'),
        schedule: { at, allowWhileIdle: true },
        extra: { slug },
      };
    }),
  });
}

/**
 * Turns the reminder on or off, or changes its time. Turning it on asks iOS for leave to notify (once);
 * returns 'denied' if that was refused (the setting then stays off).
 */
export async function setReminder(next: ReminderSetting): Promise<'ok' | 'denied'> {
  if (next.on && inRealApp()) {
    const LN = await plugin();
    const asked = await LN.requestPermissions();
    if (asked.display !== 'granted') {
      next = { ...next, on: false };
      save(next);
      await reschedule(next);
      return 'denied';
    }
  }
  save(next);
  await reschedule(next);
  return 'ok';
}

function save(s: ReminderSetting) {
  try {
    localStorage.setItem(REMINDER_KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: lasts this visit */
  }
}

/**
 * At the app's start (src/main.tsx): renews the coming reminders, follows a change of the menus'
 * language, and opens the word of a tapped reminder with `open` (the router's navigate).
 */
export function startReminders(open: (path: string) => void) {
  if (!inRealApp()) return;
  void reschedule(readReminder()).catch(() => {});
  useUiLang.subscribe((s, prev) => {
    if (s.lang !== prev.lang) void reschedule(readReminder()).catch(() => {});
  });
  // The words and pearls waiting change with every swipe: renewed a moment after the last one.
  let timer = 0;
  const renew = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void reschedule(readReminder()).catch(() => {}), 1500);
  };
  useProgress.subscribe((s, prev) => s.map !== prev.map && renew());
  useJourney.subscribe((s, prev) => s.goal !== prev.goal && renew());
  void plugin()
    .then((LN) =>
      LN.addListener('localNotificationActionPerformed', (a) => {
        const slug = (a.notification.extra as { slug?: string } | undefined)?.slug;
        if (slug && WORD_BY_SLUG.has(slug)) open(`/word/${slug}`);
      }),
    )
    .catch(() => {});
}
