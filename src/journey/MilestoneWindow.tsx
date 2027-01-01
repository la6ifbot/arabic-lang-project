import { useEffect, useId, useRef, useState } from 'react';
import { TOPIC_BY_ID } from '../lib/topics';
import { useT, useUiDir, useUiLang } from '../lib/uiLang';
import { Modal } from '../ui/Modal';
import { arPearls, arWords, type Milestone } from './logic';
import { ALL, SEAS } from './state';

/** A milestone's words, for the window and its picture. */
function words(m: Milestone, ar: boolean): { big: string; title: string; text: string } {
  if (m.kind === 'all')
    return ar
      ? { big: `${ALL.length}`, title: 'البحر كله', text: 'جمعت كل لآلئ دُرَر.' }
      : { big: `${ALL.length}`, title: 'The whole sea', text: 'You have collected every pearl in Durar.' };
  if (m.kind === 'sea') {
    const name = TOPIC_BY_ID.get(m.sea)!.name;
    const n = SEAS.find((s) => s.id === m.sea)!.slugs.length;
    return ar
      ? { big: `${n}`, title: name.ar, text: 'أكملت هذا البحر، وجمعت كل كلماته.' }
      : { big: `${n}`, title: name.en, text: 'This sea is complete: every one of its words is yours.' };
  }
  return ar
    ? { big: `${m.count}`, title: arPearls(m.count), text: `تعرف الآن ${arWords(m.count)} عربية.` }
    : { big: `${m.count}`, title: `${m.count} pearls`, text: `You now know ${m.count} Arabic words.` };
}

/** A quiet moment at 10, 50, 100 and 250 pearls, at the end of a sea and of them all, with a picture to share. */
export default function MilestoneWindow({ milestone, onClose }: { milestone: Milestone; onClose: () => void }) {
  const t = useT();
  const ar = useUiLang((s) => s.lang === 'ar');
  const dir = useUiDir();
  const titleId = useId();
  const descId = useId();
  const w = words(milestone, ar);
  const file = useRef<Promise<File> | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const draw = () =>
    (file.current ??= import('../share/image').then((m) => m.milestoneFile({ ...w, ar, name: milestone.id.replace(/\W+/g, '-') })));

  // Drawn ahead, so the share sheet opens at once.
  useEffect(() => {
    draw().catch(() => (file.current = null));
  }, []);

  const share = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const f = await draw();
      await (await import('../share/share')).shareImageInApp(f);
    } catch {
      file.current = null;
      setFailed(true);
    }
    setBusy(false);
  };

  return (
    <Modal labelledBy={titleId} describedBy={descId} onClose={onClose} className="journey-modal milestone" {...dir}>
      <div data-testid="milestone" data-milestone={milestone.id}>
        <div className="milestone-pearl" aria-hidden="true">
          <span>{w.big}</span>
        </div>
        <h2 id={titleId} className="modal-title">
          {w.title}
        </h2>
        <p id={descId} className="journey-aim">
          {w.text}
        </p>
        {failed && (
          <p className="journey-left" role="alert">
            {t('Couldn’t share the picture. Please try again.', 'تعذّرت مشاركة الصورة. حاول مرة أخرى.')}
          </p>
        )}
        <div className="modal-actions journey-actions">
          <button type="button" className="btn btn-quiet" onClick={() => void share()} disabled={busy} data-testid="milestone-share">
            {t('Share', 'شارك')}
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose} data-autofocus data-testid="milestone-close">
            {t('Keep going', 'تابع')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
