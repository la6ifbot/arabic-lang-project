/** Code point ranges kept in the trimmed Noto Naskh Arabic (inclusive). Used by scripts/subset-fonts.mjs
 *  and checked against every Arabic character the site uses in tests/unit/fonts.test.ts. */
export const KEEP = [
  [0x0020, 0x00ff], // spaces, digits and punctuation between Arabic words (if the font has them)
  [0x0600, 0x06ff], // Arabic: letters, harakat, shadda, tanwin, digits, ، ؛ ؟
  [0x200c, 0x2011], // zero-width (non-)joiner, direction marks, hyphens
  [0x204f, 0x204f], // reversed semicolon
  [0x25cc, 0x25cc], // dotted circle: what a lone haraka sits on
  [0x2e41, 0x2e41], // reversed comma
  [0xfd3e, 0xfd3f], // ornate parentheses ﴾ ﴿
];
