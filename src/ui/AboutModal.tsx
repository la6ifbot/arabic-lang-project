import { useId, type MouseEvent } from 'react';
import { isNativeApp } from '../lib/nativeApp';
import { linkHandler } from '../lib/router';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { closeAbout } from '../state/dialogs';
import { Modal } from './Modal';

/** A footer link that also closes the dialog when it navigates in place. */
const go = (path: string) => (e: MouseEvent) => {
  linkHandler(path)(e);
  if (e.defaultPrevented) closeAbout();
};

const APP = isNativeApp();

/**
 * “What is Durar?”: the same dark-glass sheet as sign-in. In the app it can be in Arabic
 * (src/lib/uiLang.ts), and it explains the sea (the owner, 10 Dec 2026: "explain the reason behind calling
 * it the sea as pearls are in the sea and design tries show that. Make it professional and add the
 * icon"), under the app's own icon. The website keeps its text and its glowing pearl.
 */
export default function AboutModal() {
  const titleId = useId();
  const descId = useId();
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');

  return (
    <Modal labelledBy={titleId} describedBy={descId} onClose={closeAbout} className="about-modal" {...useUiDir()}>
      <button type="button" className="modal-close" onClick={closeAbout} aria-label={t('Close', 'إغلاق')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {APP ? (
        <img className="about-icon" src="/icons/icon-192.png" width={64} height={64} alt="" />
      ) : (
        <div className="modal-pearl" aria-hidden="true" />
      )}
      <h2 id={titleId} className="modal-title">
        {t('What is Durar?', 'ما هي دُرَر؟')}
      </h2>
      {APP && ar ? (
        <>
          <p className="modal-reason">
            <span className="modal-reason-word">دُرَر</span> جمع دُرّة، أي اللؤلؤة
          </p>
          <div className="modal-body">
            <p id={descId} className="modal-text">
              واللؤلؤ يولد في البحر، لذلك جاءت دُرَر بحرًا: كل كلمة عربية فيها لؤلؤة تصعد إليك من الأعماق، بحركاتها كاملةً
              ومعناها وجذرها وجملةٍ تستعملها.
            </p>
            <p className="modal-text">
              وللماء والضوء وحركة البطاقات الهادئة سببٌ: فالكلمة التي تجدها تبقى معك أطول من كلمةٍ تحفظها حفظًا. اسحب لتقلّب
              الصفحات كما في كتاب عربي، وإذا عرفت كلمةً فدعها تغوص؛ فهي تعود بعد أيام قليلة، ثم بعد فترات أطول فأطول.
            </p>
            <p className="modal-text">دُرَر مجانية ولا تحتاج إلى حساب. سجّل الدخول فقط لتحفظ دُرَرك وتقدّمك على كل أجهزتك.</p>
          </div>
        </>
      ) : APP ? (
        <>
          <p className="modal-reason">
            <span className="modal-reason-word" lang="ar">
              دُرَر
            </span>{' '}
            means “pearls”
          </p>
          <div className="modal-body">
            <p id={descId} className="modal-text">
              Pearls are found in the sea, so Durar is a sea: each Arabic word is a pearl that rises from the deep to meet you,
              with its full vowel marks, its meaning, its root and a sentence that uses it.
            </p>
            <p className="modal-text">
              The water, the light and the slow drift of the cards are there for a reason: a word you find stays with you longer
              than one you drill. Swipe to turn the pages, like an Arabic book. When you know a word, let it sink; it resurfaces
              after a few days, then after longer and longer gaps.
            </p>
            <p className="modal-text">
              Durar is free and needs no account. Sign in only to keep your pearls and your progress on every device.
            </p>
          </div>
        </>
      ) : (
        <>
          <p className="modal-reason">
            <span className="modal-reason-word" lang="ar">
              دُرَر
            </span>{' '}
            means “pearls”
          </p>
          <div className="modal-body">
            <p id={descId} className="modal-text">
              Durar is a quiet place to meet beautiful Arabic words, one at a time. Each word is a pearl drifting in the sea,
              with its full vowel marks, its meaning, its root and a few example sentences.
            </p>
            <p className="modal-text">
              Swipe right for the next word and left to go back, like turning the pages of an Arabic book. When you know a
              word, swipe it up and it sinks into the deep. Words you know come back after a few days, then after longer and
              longer gaps, so they stay with you.
            </p>
            <p className="modal-text">
              It’s free, and you don’t need an account. Sign in only if you want to save pearls and keep your progress on
              every device.
            </p>
          </div>
        </>
      )}
      <div className="modal-actions">
        <button type="button" className="btn btn-primary" onClick={closeAbout} data-autofocus>
          {t('Start exploring', 'ابدأ الاستكشاف')}
        </button>
      </div>
      <p className="modal-privacy">
        <a href="/credits" onClick={go('/credits')}>
          {t('Credits', 'شكر وتقدير')}
        </a>
        <span aria-hidden="true"> · </span>
        <a href="/privacy" onClick={go('/privacy')}>
          {t('Privacy', 'الخصوصية')}
        </a>
        <span aria-hidden="true"> · </span>
        <a href="/support" onClick={go('/support')}>
          {t('Help', 'المساعدة')}
        </a>
      </p>
    </Modal>
  );
}
