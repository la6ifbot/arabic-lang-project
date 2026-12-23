import { useId, useState, type FormEvent } from 'react';
import { sendReport, type ReportError, type ReportKind } from '../lib/reportApi';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { WORD_BY_SLUG } from '../lib/words';
import { Modal } from './Modal';

const KINDS: [kind: ReportKind, en: string, ar: string][] = [
  ['meaning', 'The meaning', 'المعنى'],
  ['sentence', 'The sentence or its translation', 'الجملة أو ترجمتها'],
  ['voice', 'The voice', 'النطق'],
  ['spelling', 'The spelling or vowel marks', 'الكتابة أو التشكيل'],
  ['other', 'Something else', 'شيء آخر'],
];

const NOTE_MAX = 500;

/** “Something not right on this card?”: what kind of mistake, an optional note, Send (src/ui/ReportButton.tsx). */
export default function ReportDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const word = WORD_BY_SLUG.get(slug);
  const t = useT();
  const dir = useUiDir();
  const lang = useUiLang((s) => s.lang);
  const titleId = useId();
  const noteId = useId();
  const [kind, setKind] = useState<ReportKind>();
  const [note, setNote] = useState('');
  const [state, setState] = useState<'form' | 'sending' | 'sent' | ReportError>('form');

  const errors: Record<ReportError, string> = {
    rate_limited: t('That’s a lot of reports for now. Please try again later.', 'أرسلت بلاغات كثيرة الآن. حاول مرة أخرى لاحقًا.'),
    network: t('No connection. Check the internet and try again.', 'لا يوجد اتصال. تحقّق من الإنترنت وحاول مرة أخرى.'),
    server: t('Something went wrong. Please try again.', 'حدث خطأ. حاول مرة أخرى.'),
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!kind || state === 'sending') return;
    setState('sending');
    try {
      await sendReport({ slug, kind, note: note.trim(), lang });
      setState('sent');
    } catch (err) {
      const code = (err as Error).message as ReportError;
      setState(code in errors ? code : 'server');
    }
  };

  return (
    <Modal labelledBy={titleId} onClose={onClose} className="report-modal" {...dir}>
      <button type="button" className="modal-close" onClick={onClose} aria-label={t('Close', 'إغلاق')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {state === 'sent' ? (
        <>
          <h2 id={titleId} className="modal-title report-title">
            {t('Thank you!', 'شكرًا لك!')}
          </h2>
          <p className="modal-text report-thanks" role="status" data-testid="report-sent">
            {t('We’ll look at this card and put it right.', 'سنراجع هذه البطاقة ونصحّح الخطأ.')}
          </p>
          <div className="modal-actions report-actions">
            <button type="button" className="btn btn-primary" onClick={onClose} data-autofocus>
              {t('Done', 'تم')}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={send} noValidate>
          <h2 id={titleId} className="modal-title report-title">
            {t('Something not right?', 'هل في البطاقة خطأ؟')}
          </h2>
          {word && (
            <p className="modal-reason report-word" lang="ar" dir="rtl">
              <span className="modal-reason-word">{word.ar}</span>
            </p>
          )}
          <fieldset className="report-kinds">
            <legend className="report-legend">{t('What’s wrong?', 'ما الخطأ؟')}</legend>
            {KINDS.map(([k, en, ar]) => (
              <label key={k} className="report-kind">
                <input type="radio" name="report-kind" value={k} checked={kind === k} onChange={() => setKind(k)} data-testid={`report-kind-${k}`} />
                <span>{t(en, ar)}</span>
              </label>
            ))}
          </fieldset>
          <div className="field report-field">
            <label htmlFor={noteId}>{t('Tell us more (optional)', 'أخبرنا بالمزيد (اختياري)')}</label>
            <textarea
              id={noteId}
              // Empty, its hint follows the menus; once typed in, the text's own direction.
              dir={note ? 'auto' : lang === 'ar' ? 'rtl' : 'ltr'}
              rows={3}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('For example: the voice says…', 'مثلًا: النطق يقول…')}
              data-testid="report-note"
            />
          </div>
          <p className="report-privacy">
            {t('Reports are anonymous: we only see the card and what you write.', 'البلاغ دون اسم: نرى البطاقة وما تكتبه فقط.')}
          </p>
          {state !== 'form' && state !== 'sending' && (
            <p className="form-error report-error" role="alert" data-testid="report-error">
              {errors[state]}
            </p>
          )}
          <div className="modal-actions report-actions">
            <button type="button" className="btn btn-quiet" onClick={onClose}>
              {t('Cancel', 'إلغاء')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={!kind || state === 'sending'} data-testid="report-send">
              {state === 'sending' ? t('Sending…', 'جارٍ الإرسال…') : t('Send', 'إرسال')}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
