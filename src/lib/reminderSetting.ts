// The daily reminder's setting, kept on the phone (src/lib/dailyReminder.ts does the scheduling). Tiny,
// so the "?" menu can show it without loading the reminder code.
export const REMINDER_KEY = 'durar-reminder';

export interface ReminderSetting {
  on: boolean;
  /** "HH:MM", the phone's own time. */
  time: string;
}

export function readReminder(): ReminderSetting {
  try {
    const v = JSON.parse(localStorage.getItem(REMINDER_KEY) ?? 'null') as Partial<ReminderSetting> | null;
    if (v && typeof v.on === 'boolean' && /^\d\d:\d\d$/.test(v.time ?? '')) return { on: v.on, time: v.time! };
  } catch {
    /* storage blocked or unreadable: off */
  }
  return { on: false, time: '08:00' };
}
