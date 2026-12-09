/**
 * The reading light's word starts (src/lib/voice.ts). Polly marks no start for some words: it says a
 * word beginning with the article together with the word before it ("kāna l-ghawṣu", one mark), as
 * Arabic is spoken. Those words (null) share the time between the known starts around them evenly;
 * after the last known start, the time up to `endMs`, the end of the audio.
 */
export function spreadTimes(t: readonly (number | null)[], endMs: number): number[] {
  const out = t.map((s) => s ?? NaN);
  for (let i = 0; i < out.length; ) {
    if (!Number.isNaN(out[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < out.length && Number.isNaN(out[j])) j++;
    const from = i > 0 ? out[i - 1] : 0;
    const to = j < out.length ? out[j] : Math.max(endMs, from);
    const parts = j - i + 1;
    for (let k = i; k < j; k++) out[k] = Math.round(from + ((to - from) * (k - i + 1)) / parts);
    i = j;
  }
  return out;
}
