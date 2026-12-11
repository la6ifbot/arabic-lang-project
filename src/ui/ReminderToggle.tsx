import { useState } from 'react';
import { readReminder, type ReminderSetting } from '../lib/reminderSetting';
import { useT } from '../lib/uiLang';

/**
 * “Daily reminder” in the iPhone app's “?” menu (src/lib/dailyReminder.ts): on or off, and when on, the
 * time of day, which iOS picks with its own wheel. If iOS was told no, it says where to change that.
 */
export function ReminderToggle() {
  const t = useT();
  const [setting, setSetting] = useState<ReminderSetting>(readReminder);
  const [denied, setDenied] = useState(false);
  const apply = (next: ReminderSetting) => {
    setSetting(next);
    setDenied(false);
    void import('../lib/dailyReminder').then(({ setReminder }) =>
      setReminder(next).then((r) => {
        if (r === 'denied') {
          setSetting({ ...next, on: false });
          setDenied(true);
        }
      }),
    );
  };
  return (
    <>
      <button
        type="button"
        className="help-setting"
        aria-pressed={setting.on}
        onClick={() => apply({ ...setting, on: !setting.on })}
        data-testid="menu-reminder"
      >
        {t('Daily reminder', 'تذكير يومي')}
      </button>
      {setting.on && (
        <input
          type="time"
          className="help-setting help-time"
          aria-label={t('Reminder time', 'وقت التذكير')}
          value={setting.time}
          onChange={(e) => /^\d\d:\d\d$/.test(e.target.value) && apply({ ...setting, time: e.target.value })}
          data-testid="menu-reminder-time"
        />
      )}
      {denied && (
        <p className="help-note" role="status">
          {t(
            'Notifications are off for Durar: turn them on in Settings → Durar.',
            'الإشعارات متوقفة لدُرَر: فعّلها من الإعدادات ← دُرَر.',
          )}
        </p>
      )}
    </>
  );
}
