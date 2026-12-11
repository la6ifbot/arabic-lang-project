import { describe, expect, it } from 'vitest';
import { wordFromAppLink } from '../../src/lib/appLinks';

describe('links into the iPhone app (src/lib/appLinks.ts)', () => {
  // The widget's tap: durar://word/<slug> (ios/App/DurarWidget/DurarWidget.swift).
  it('names the word a durar://word/ link points to', () => {
    expect(wordFromAppLink('durar://word/durrah')).toBe('durrah');
    expect(wordFromAppLink('durar://word/durrah/')).toBe('durrah');
  });

  it('ignores anything else: an unknown word, another scheme or path', () => {
    expect(wordFromAppLink('durar://word/no-such-word')).toBeNull();
    expect(wordFromAppLink('https://durar.space/word/durrah')).toBeNull();
    expect(wordFromAppLink('durar://sea/water')).toBeNull();
    expect(wordFromAppLink('')).toBeNull();
  });
});
