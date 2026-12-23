import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { accountsMode } from '../account/backend';
import { HELP_SEEN_KEY } from '../account/storageKeys';
import { hasAuthCallback } from '../account/urlState';
import { emailSignupEnabled } from '../lib/flags';
import { offersFullscreen } from '../lib/fullscreen';
import { isNativeApp } from '../lib/nativeApp';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { landingTopic, slugFromLocation } from '../lib/router';
import { useVoiceModule } from '../lib/voiceLoader';
import { openAbout, openSubscribe } from '../state/dialogs';
import { startTour } from '../state/tour';
import { ReminderToggle } from './ReminderToggle';

/** The app's widget tip at the menu's foot, loaded with the open menu (src/ui/WidgetTip.tsx). */
const WidgetTip = lazy(() => import('./WidgetTip'));
import { useDurar } from '../state/store';

// Read at startup, before the site tidies the URL. An email or sign-in link landing never opens it,
// and a shared word (/word/<slug>) or topic (/sea/<topic>, whose introduction opens instead) is never
// covered: the “?” only glows, and the box waits.
const cameFromAuthLink = hasAuthCallback();
const cameFromLink = slugFromLocation() !== null || landingTopic !== null;

function seen() {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) !== null;
  } catch {
    return true; // storage blocked: don't open it on every visit
  }
}

function markSeen() {
  try {
    localStorage.setItem(HELP_SEEN_KEY, '1');
  } catch {
    /* storage blocked */
  }
}

/**
 * “?” in the top-left corner: a small box with how to use the sea, the view settings (Text-only view,
 * Slow voice, Daily email: on phones this is their only place) and a way into “What is Durar?”.
 * On a first visit the short walk-through (src/ui/Tour.tsx) starts by itself once the sea is ready
 * (`ready`), in place of this box; after that, the box opens only from the “?”, and its “Show me
 * around” runs the walk-through again. Arriving on a shared word, the “?” glows gently instead,
 * until it is opened or a later visit starts the walk-through.
 */
export function HelpBox({ ready = false, textToggle = false }: { ready?: boolean; textToggle?: boolean }) {
  const [open, setOpen] = useState(false);
  const textMode = useDurar((s) => s.textMode);
  const setTextMode = useDurar((s) => s.setTextMode);
  const voice = useVoiceModule();
  const [hint, setHint] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxId = useId();
  const titleId = useId();
  // The app's menus can be in Arabic (src/lib/uiLang.ts): the app's own list, right to left.
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const dir = useUiDir();

  useEffect(() => {
    // Not over a dialog or a linked word or topic: those visitors came for something else.
    if (!ready || seen() || document.body.dataset.modal || cameFromAuthLink) return;
    if (cameFromLink) {
      setHint(true);
      return;
    }
    markSeen();
    startTour();
  }, [ready]);

  useEffect(() => {
    if (!open) return;
    markSeen();
    setHint(false);
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.body.dataset.modal) return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="help">
      <button
        ref={button}
        type="button"
        className="help-btn"
        aria-expanded={open}
        aria-controls={boxId}
        aria-label={t('How it works and settings', 'طريقة الاستخدام والإعدادات')}
        data-hint={hint || undefined}
        onClick={() => setOpen((o) => !o)}
        data-testid="help-button"
      >
        <span aria-hidden="true">?</span>
      </button>
      <div ref={box} id={boxId} className="help-box" role="region" aria-labelledby={titleId} hidden={!open} data-testid="help-box" {...dir}>
        <h2 id={titleId} className="help-title">
          {t('How it works', 'طريقة الاستخدام')}
        </h2>
        {ar ? (
          <ul className="help-list">
            {/* First (the owner, 23 Dec 2026: "make the users aware that they can press the letter... it's not in ?"). */}
            <li>
              <span className="help-key">اضغط على الكلمة العربية الكبيرة</span> لترى حروفها، وأشكال كل حرف، ومقاطعها.
            </li>
            <li>
              <span className="help-key">اسحب يمينًا</span> للكلمة التالية، كأنك تقلّب صفحة في كتاب عربي.
            </li>
            <li>
              <span className="help-key">اسحب يسارًا</span> للعودة إلى الكلمة السابقة، وزرّ <bdi lang="en">Previous</bdi> يفعل
              الشيء نفسه.
            </li>
            <li>
              <span className="help-key">اسحب للأعلى</span> إذا كنت تعرف الكلمة، فتغوص اللؤلؤة في الأعماق وتعود لاحقًا. غيّرت
              رأيك؟ اضغط <bdi lang="en">Undo</bdi>.
            </li>
            <li>الكلمات التي لا تحدّدها تعود من تلقاء نفسها في موعدها.</li>
            <li>
              <bdi lang="en" className="help-key">
                Words to learn
              </bdi>
              : يعرض الكتاب تحت البطاقة كلمةً لتتعلّمها من كل جملة، مع معناها.
            </li>
            <li>
              <span className="help-key">اضغط مطوّلًا على مكبّر الصوت</span> لتسمع الكلمة أو الجملة ببطء.
            </li>
            <li>
              <span className="help-key">اضغط على لؤلؤة</span> في الخلفية لتقريبها.
            </li>
            <li>
              <span className="help-key">ابحث</span> بالعربية أو الإنجليزية في الأعلى.
            </li>
            {accountsMode !== 'off' && (
              <li>
                <span className="help-key">احفظ</span> كلمةً باللؤلؤة الصغيرة على بطاقتها، وسجّل الدخول لتبقى لآلئك على كل
                أجهزتك.
              </li>
            )}
          </ul>
        ) : (
          <ul className="help-list">
            <li>
              <span className="help-key">Swipe right</span>
              <span className="help-kbd"> or press →</span> for the next word, like turning a page in an Arabic book.
            </li>
            <li>
              <span className="help-key">Swipe left</span>
              <span className="help-kbd"> or press ←</span> to go back to the previous word. The Previous button
              <span className="help-kbd"> and Backspace</span> do the same.
            </li>
            <li>
              <span className="help-key">Swipe up</span>
              <span className="help-kbd"> or press ↑</span> when you know the word. The pearl sinks into the deep and comes
              back later. Changed your mind? Tap Undo.
            </li>
            <li>
              Words you don’t mark simply come back on their own schedule.
            </li>
            {isNativeApp() ? (
              <li>
                <span className="help-key">Words to learn</span>: the book under the card shows a word to learn from
                each sentence, with its meaning.
              </li>
            ) : (
              <li>
                <span className="help-key">Hard words</span> in a sentence: the book under the card
                <span className="help-kbd"> or press W</span> gives their meanings.
              </li>
            )}
            {isNativeApp() && (
              <li>
                <span className="help-key">Hold a speaker</span> to hear the word or the sentence slowly.
              </li>
            )}
            <li>
              <span className="help-key">Tap a pearl</span> in the background to bring it forward.
            </li>
            {/* In the app this one shows first (.help-first in src/styles.css), so new users meet it. */}
            <li className="help-first">
              <span className="help-key">Tap the Arabic word</span>
              <span className="help-kbd"> or press L</span> to see its letters, one pearl at a time.
            </li>
            <li>
              <span className="help-key">Search</span> in Arabic or English, top right.<span className="help-kbd"> Press / to jump there.</span>
            </li>
            {offersFullscreen() && (
              <li>
                <span className="help-key">Full screen</span> with the button next to “?”<span className="help-kbd"> or press F</span>.
              </li>
            )}
            {accountsMode !== 'off' && (
              <li>
                <span className="help-key">Save</span> a word with the small pearl on its
                card<span className="help-kbd">, or press S</span>. Sign in to keep your
                pearls on every device.
              </li>
            )}
          </ul>
        )}
        {(textToggle || voice || emailSignupEnabled || isNativeApp()) && (
          <div className="help-settings" role="group" aria-label={t('Settings', 'الإعدادات')}>
            {textToggle && (
              <button type="button" className="help-setting" aria-pressed={textMode} onClick={() => setTextMode(!textMode)} data-testid="menu-text-view">
                {t('Text-only view', 'عرض النص فقط')}
              </button>
            )}
            {/* In the app a held speaker plays slowly instead (src/ui/Voice.tsx; the owner, 11 Dec 2026). */}
            {voice && !isNativeApp() && (
              <voice.SlowToggle className="help-setting" testId="menu-slow-voice" label={t('Slow voice', 'صوت أبطأ')} />
            )}
            {/* The app's daily notification with the Pearl of the Day (the owner, 11 Dec 2026). */}
            {isNativeApp() && <ReminderToggle />}
            {emailSignupEnabled && (
              <button
                type="button"
                className="help-setting"
                aria-haspopup="dialog"
                onClick={() => {
                  setOpen(false);
                  openSubscribe();
                }}
                data-testid="menu-daily-email"
              >
                {t('Daily email', 'بريد يومي')}
              </button>
            )}
          </div>
        )}
        <div className="help-links">
          <button
            type="button"
            className="help-about"
            onClick={() => {
              setOpen(false);
              startTour();
            }}
            data-testid="tour-open"
          >
            {t('Show me around', 'جولة تعريفية')}
          </button>
          <button
            type="button"
            className="help-about"
            onClick={() => {
              setOpen(false);
              openAbout();
            }}
            data-testid="about-open"
          >
            {t('What is Durar?', 'ما هي دُرَر؟')}
          </button>
        </div>
        {isNativeApp() && open && (
          <Suspense fallback={null}>
            <WidgetTip />
          </Suspense>
        )}
      </div>
    </div>
  );
}
