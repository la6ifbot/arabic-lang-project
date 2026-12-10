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
  return (
    <div className={`card-actions ${className}`}>
      {speakers && voice && <voice.Listen slug={slug} />}
      <AnatomyButton slug={slug} />
      <WordsButton slug={slug} />
      <ShareButton slug={slug} />
      {save && <SaveButton slug={slug} />}
    </div>
  );
}
