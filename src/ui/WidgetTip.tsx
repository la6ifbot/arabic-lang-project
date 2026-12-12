import { useT } from '../lib/uiLang';
import { TODAY, WORD_BY_SLUG } from '../lib/words';

/**
 * The foot of the iPhone app's “?” menu: a small preview of the Home Screen widget (ios/App/DurarWidget)
 * with today's word, which opens to the three steps for adding it (the owner, 11 Dec 2026: "tell the users
 * that they can add the widget ... and show them a little preview of it"). Loaded with the menu, not
 * at first paint (src/ui/HelpBox.tsx).
 */
export default function WidgetTip() {
  const t = useT();
  const word = WORD_BY_SLUG.get(TODAY.slug);
  if (!word) return null;
  return (
    <details className="widget-tip" data-testid="widget-tip">
      <summary>
        <span className="widget-mini" aria-hidden="true">
          <span className="widget-mini-pearl" />
          <span className="widget-mini-ar" lang="ar" dir="rtl">
            {word.ar}
          </span>
          <span className="widget-mini-tr">{word.translit}</span>
        </span>
        <span className="widget-tip-text">
          <span className="widget-tip-title">{t('Today’s word on your Home Screen', 'كلمة اليوم على شاشتك الرئيسية')}</span>
          <span className="widget-tip-sub">{t('Add the Durar widget: how', 'أضف أداة دُرَر: الطريقة')}</span>
        </span>
      </summary>
      <ol className="widget-tip-steps">
        <li>{t('Press and hold an empty spot on the Home Screen.', 'اضغط مطوّلًا على مكان فارغ في الشاشة الرئيسية.')}</li>
        <li>{t('Tap Edit, then Add Widget.', 'اضغط «تعديل» ثم «إضافة أداة».')}</li>
        <li>{t('Search for Durar, choose a size, and tap Add Widget.', 'ابحث عن دُرَر، واختر الحجم، ثم اضغط «إضافة أداة».')}</li>
      </ol>
    </details>
  );
}
