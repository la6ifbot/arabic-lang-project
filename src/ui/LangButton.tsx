import { setUiLang, UI_LANG_APP, useUiLang } from '../lib/uiLang';

/**
 * EN | ع beside “?” in the iPhone app: a toggle switch for the menus' language (src/lib/uiLang.ts),
 * its knob on the language in use (the owner, 10 Dec 2026: the single button "is confusing. Make it like a
 * switch"). The ع is in the site's Arabic face, like the دُرَر beside it. Not on the website.
 */
export function LangButton() {
  const ar = useUiLang((s) => s.lang === 'ar');
  if (!UI_LANG_APP) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ar}
      className="lang-switch"
      aria-label={ar ? 'القوائم بالعربية' : 'Arabic menus'}
      onClick={() => setUiLang(ar ? 'en' : 'ar')}
      data-testid="lang-button"
    >
      <span className="lang-en" lang="en" aria-hidden="true">
        EN
      </span>
      <span className="lang-ar" lang="ar" aria-hidden="true">
        ع
      </span>
    </button>
  );
}
