import { setUiLang, UI_LANG_APP, useUiLang } from '../lib/uiLang';

/**
 * ع / EN next to “?” in the iPhone app: the menus and the sign-in window in Arabic or English
 * (src/lib/uiLang.ts). It shows the language it switches to. Not on the website.
 */
export function LangButton() {
  const lang = useUiLang((s) => s.lang);
  if (!UI_LANG_APP) return null;
  const next = lang === 'ar' ? 'en' : 'ar';
  return (
    <button
      type="button"
      className="help-btn lang-btn"
      lang={next}
      aria-label={next === 'ar' ? 'القوائم بالعربية' : 'Menus in English'}
      onClick={() => setUiLang(next)}
      data-testid="lang-button"
    >
      <span aria-hidden="true">{next === 'ar' ? 'ع' : 'EN'}</span>
    </button>
  );
}
