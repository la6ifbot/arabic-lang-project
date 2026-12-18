import { isNativeApp } from '../lib/nativeApp';
import { useT } from '../lib/uiLang';
import { useVoiceModule } from '../lib/voiceLoader';
import { AnatomyButton } from './AnatomyButton';
import { SaveButton } from './SaveButton';
import { ShareButton } from './ShareButton';
import { WordsButton } from './WordsButton';

/**
 * The focused card's controls. Over the 3D card (`speakers`) they are one centred row just below the
 * card (src/scene/SaveAnchor.tsx): Listen (word, sentence), Letters, Hard words (on cards that have
 * some), Share and the save pearl,
 * since the card's text is drawn in the scene. The text-only card has its speakers beside the text
 * instead, and these three top-right.
 */
/** The iPhone app (read once: a test's stand-in for it doesn't outlive @capacitor/core loading). */
const APP = isNativeApp();

export function CardActions({
  slug,
  className = '',
  speakers = false,
  save = true,
}: {
  slug: string;
  className?: string;
  speakers?: boolean;
  /** False in the iPhone app's row: its save pearl sits inside the card's top-right corner (App.tsx). */
  save?: boolean;
}) {
  const voice = useVoiceModule();
  const t = useT();
  return (
    <div className={`card-actions ${className}`}>
      {speakers && voice && <voice.Listen slug={slug} />}
      <AnatomyButton slug={slug} />
      <WordsButton slug={slug} />
      <ShareButton slug={slug} />
      {save && <SaveButton slug={slug} />}
      {/* The app's row under the 3D card: a quiet line, always there, that a hold plays it slowly (the owner,
          18 Dec 2026: "I want it somehow always be there for users"; it replaces the bubble of 15 Dec). */}
      {speakers && APP && (
        <p className="slow-line" dir="auto" data-testid="slow-line">
          {t('Hold a speaker for a slower voice', 'اضغط مطوّلًا على السمّاعة لصوت أبطأ')}
        </p>
      )}
    </div>
  );
}
