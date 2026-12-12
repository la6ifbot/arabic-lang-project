import { describe, expect, it } from 'vitest';
import { rootFormatError, validateRoots } from '../../scripts/lib/root-schema.mjs';
import { ROOT_LETTER_CODES, rootId, sameRoot } from '../../shared/roots';
import words from '../../src/data/words.json';

describe('root page addresses (the owner’s choice: dotted letters doubled)', () => {
  it('spell each root letter by letter', () => {
    expect(rootId('ك ت ب')).toBe('k-t-b');
    expect(rootId('ص ب ر')).toBe('ss-b-r');
    expect(rootId('س ب ح')).toBe('s-b-hh');
    expect(rootId('ع ش ق')).toBe('e-sh-q');
    expect(rootId('ح ب ب')).toBe('hh-b-b');
    expect(rootId('ه ب ب')).toBe('h-b-b');
    expect(rootId('ط ي ر')).toBe('tt-y-r');
    expect(rootId('ل ء ل ء')).toBe('l-a-l-a');
  });

  it('read hamza on a seat as the same root letter', () => {
    expect(rootId('أ م ل')).toBe('a-m-l');
    expect(sameRoot('أ م ل', 'ء م ل')).toBe(true);
  });

  it('never give two letters, or two roots, the same address', () => {
    const codes = Object.values(ROOT_LETTER_CODES);
    expect(new Set(codes).size).toBe(codes.length);
    const roots = [...new Set(words.filter((w) => w.root).map((w) => w.root!.replace(/أ/g, 'ء')))];
    expect(new Set(roots.map(rootId)).size).toBe(roots.length);
  });
});

describe('root strings in words.json', () => {
  it('are 3 or 4 root letters', () => {
    expect(rootFormatError('ك ت ب')).toBeNull();
    expect(rootFormatError('ل ء ل ء')).toBeNull();
    expect(rootFormatError('كتب')).toMatch(/separated by single spaces/);
    expect(rootFormatError('ك ت')).toMatch(/3 or 4/);
    expect(rootFormatError('ق ا ل')).toMatch(/"ا", which is not a root letter/);
    expect(rootFormatError('ر ء ى')).toMatch(/"ى"/);
  });
});

// A small world: two cards from ص ب ر, one from ك ت ب, one loanword.
const W = [
  { slug: 'sabr', ar: 'صَبْر', translit: 'ṣabr', meanings: ['patience'], root: 'ص ب ر' },
  { slug: 'sabbar', ar: 'صَبَّار', translit: 'ṣabbār', meanings: ['cactus'], root: 'ص ب ر' },
  { slug: 'maktab', ar: 'مَكْتَب', translit: 'maktab', meanings: ['desk, office'], root: 'ك ت ب' },
  { slug: 'firdaws', ar: 'فِرْدَوْس', translit: 'firdaws', meanings: ['paradise'], rootNote: 'A loanword, from Persian by way of Greek: Arabic has no root for it.' },
];
const KTB = {
  letters: 'ك ت ب',
  meaning: { en: 'writing, and what is written', ar: 'الكتابة وما يُكتب' },
  relatives: [
    { ar: 'كِتَاب', translit: 'kitāb', meaning: 'book' },
    { ar: 'كَاتِب', translit: 'kātib', meaning: 'writer' },
  ],
  sources: ['Hans Wehr', 'Lane'],
};
const SBR = {
  letters: 'ص ب ر',
  meaning: { en: 'holding firm; enduring', ar: 'الحبس والتحمّل' },
  relatives: [
    { ar: 'صَابِر', translit: 'ṣābir', meaning: 'patient' },
    { ar: 'اِصْطِبَار', translit: 'iṣṭibār', meaning: 'forbearance' },
  ],
  sources: ['Lisān al-ʿArab'],
};

describe('the roots registry (decisions 18–19)', () => {
  it('accepts a complete, sorted registry', () => {
    const r = validateRoots([KTB, SBR], W, { complete: true });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    // k-t-b: 1 card + 2 relatives; ss-b-r: 2 cards + 2 relatives. Both reach a root page.
    expect(r.stats).toMatchObject({ registry: 2, roots: 2, pages: 2, pendingWords: 0, pendingRoots: 0 });
  });

  it('counts what is still to do as a warning until the last batch, then as an error', () => {
    const words = [...W, { slug: 'qindil', ar: 'قِنْدِيل', translit: 'qindīl', meanings: ['oil lamp'] }];
    const draft = validateRoots([KTB], words, { complete: false });
    expect(draft.errors).toEqual([]);
    expect(draft.warnings.join('\n')).toMatch(/1 word with neither a root nor a rootNote: qindil/);
    expect(draft.warnings.join('\n')).toMatch(/1 root used by cards and not in src\/data\/roots.json yet: \/root\/ss-b-r/);
    const done = validateRoots([KTB], words, { complete: true });
    expect(done.errors).toHaveLength(2);
  });

  it('catches mistakes in an entry', () => {
    const bad = [
      { ...KTB, relatives: [KTB.relatives[0]], sources: ['Wikipedia'], extra: 1 },
      { ...SBR, letters: 'أ م ل' }, // no card, hamza on a seat, and /root/a-m-l sorts before /root/k-t-b
    ];
    const errors = validateRoots(bad, W, { complete: false }).errors.join('\n');
    expect(errors).toMatch(/write hamza as ء/);
    expect(errors).toMatch(/no card has this root/);
    expect(errors).not.toMatch(/relatives must list/); // one relative is allowed (a thin root)
    expect(errors).toMatch(/unknown source "Wikipedia"/);
    expect(errors).toMatch(/unknown field "extra"/);
    expect(errors).toMatch(/must be sorted by address/);
  });

  it('allows a root with fewer than two relatives, and counts it as thin', () => {
    const ok = validateRoots([KTB, { ...SBR, relatives: [] }], W, { complete: true });
    expect(ok.errors).toEqual([]);
    expect(ok.stats.thin).toEqual(['ss-b-r']);
    const five = Array.from({ length: 5 }, (_, i) => ({ ar: `صَبِر${'ا'.repeat(i)}`, translit: 'ṣabir', meaning: 'x' }));
    expect(validateRoots([KTB, { ...SBR, relatives: five }], W).errors.join('\n')).toMatch(/up to 4/);
  });

  it('keeps cards out of the relatives, and every relative vowelled and transliterated', () => {
    const entry = {
      ...SBR,
      relatives: [
        { ar: 'صَبَّار', translit: 'ṣabbār', meaning: 'cactus' },
        { ar: 'صابر', translit: 'Sabir', meaning: 'patient' },
      ],
    };
    const errors = validateRoots([entry], W, { complete: false }).errors.join('\n');
    expect(errors).toMatch(/is already a card \(sabbar\)/);
    // Same letters, other vowels, another word: صَبَرَ “to be patient” is not the card صَبْر.
    const verb = { ...SBR, relatives: [{ ar: 'صَبَرَ', translit: 'ṣabara', meaning: 'to be patient' }] };
    expect(validateRoots([verb], W, { complete: false }).errors).toEqual([]);
    expect(errors).toMatch(/ar must be the word in Arabic with its vowel marks/);
    expect(errors).toMatch(/translit must follow/);
  });

  it('checks rootNote and the highlight override against the word', () => {
    const words = [
      { ...W[2], rootAt: [1, 2, 3] }, // مَكْتَب: م ك ت ب, the root is letters 1–3
      { ...W[0], rootAt: [0, 2, 1] }, // backwards
      { ...W[3], root: 'ف ر د', rootNote: 'both' },
      { slug: 'hubb', ar: 'حُبّ', translit: 'ḥubb', meanings: ['love'], root: 'ح ب ب', rootAt: [0, 1, 1] }, // shadda: ب twice
      { slug: 'kalb', ar: 'كَلْب', translit: 'kalb', meanings: ['dog'], root: 'ك ل ب', rootAt: [0, 1, 1] }, // ل has no shadda
      { slug: 'qaim', ar: 'قَائِم', translit: 'qāʾim', meanings: ['standing'], root: 'ق و م', rootAt: [0, 2, 3] }, // و written as ئ
    ];
    const errors = validateRoots([], words, { complete: false }).errors.join('\n');
    expect(errors).not.toMatch(/maktab/);
    expect(errors).not.toMatch(/hubb/);
    expect(errors).not.toMatch(/qaim/);
    expect(errors).toMatch(/sabr: rootAt must go forward/);
    expect(errors).toMatch(/firdaws: rootNote is for a word with no root/);
    expect(errors).toMatch(/kalb: rootAt must go forward/);
    expect(errors).toMatch(/kalb: rootAt: letter 1 is ل, which can't stand for the root letter ب/);
  });
});
