// The iPhone app's menus in Arabic or English (the owner, 9 Dec 2026: "add arabic language to the menus
// and help and about durar"; then "just the menus and login"). In Arabic: the “?” menu, “What is
// Durar?”, the account menu, the sea menu's extra item and the sign-in window, each laid out right to
// left. The cards, the walk-through and the buttons under the card stay as they are. It starts in the
// iPhone's language (the app declares English and Arabic in ios/App/App/Info.plist, so iOS tells the
// page) and the ع / EN button in the top bar (src/ui/LangButton.tsx) changes it, remembered on the
// phone. The website is always English.
import { create } from 'zustand';
import { isNativeApp } from './nativeApp';

export type UiLang = 'en' | 'ar';

const KEY = 'durar-ui-lang';
/** Read once at start, like src/scene/Runtime.tsx (Capacitor's own code replaces the tests' stand-in later). */
export const UI_LANG_APP = typeof window !== 'undefined' && isNativeApp();

function initial(): UiLang {
  if (!UI_LANG_APP) return 'en';
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    /* storage blocked: the phone's language */
  }
  const phone = (navigator.languages?.[0] ?? navigator.language ?? '').toLowerCase();
  return phone.startsWith('ar') ? 'ar' : 'en';
}

export const useUiLang = create<{ lang: UiLang }>(() => ({ lang: initial() }));

export function setUiLang(lang: UiLang) {
  useUiLang.setState({ lang });
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* storage blocked: lasts this visit */
  }
}

/** The menu text in the chosen language: `t('Sign in', 'تسجيل الدخول')`. */
export function useT() {
  const ar = useUiLang((s) => s.lang === 'ar');
  return (en: string, arText: string) => (ar ? arText : en);
}

/** The same outside React (a message set from a store). */
export const tNow = (en: string, ar: string) => (useUiLang.getState().lang === 'ar' ? ar : en);

/** `dir`/`lang` for a menu or window: right to left in Arabic, nothing in English. */
export function useUiDir() {
  const ar = useUiLang((s) => s.lang === 'ar');
  return ar ? ({ dir: 'rtl', lang: 'ar' } as const) : {};
}
