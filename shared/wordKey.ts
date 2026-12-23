/**
 * One word of a card's sentence, said by itself (the iPhone app, when a word is tapped; the owner, 23 Dec 2026).
 * It sits beside the sentence's audio, so the site needs no list of its own: a sentence whose text or sounds
 * change gets a new name, and its words with it. Bump `w1` to remake the words alone (shared/audio.ts `aloneText`).
 */
export const sentenceWordKey = (sentenceKey: string, i: number) => sentenceKey.replace(/\.mp3$/, `.w1-${i}.mp3`);
