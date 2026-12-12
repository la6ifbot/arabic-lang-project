# Durar content guide

How words reach the site, how to write them, and what may be used. The rules the computer checks
live in `scripts/lib/word-schema.mjs` (`npm run validate:data`); this page is for the people.

## How a word reaches the site

```
Google Sheet ──Run "Import from the Sheet"──▶ pull request (summary + preview) ──the owner merges──▶ durar.space
```

1. Edit the **Durar words** Google Sheet: add rows, fix cells, mark reviews.
2. On GitHub, open **Actions → Import from the Sheet → Run workflow** (works in the GitHub phone
   app too). Leave **Allow removals** unticked unless you deleted rows on purpose.
3. The workflow downloads the Sheet, checks every row and opens a pull request titled
   *Content: import from the Sheet*. Its description lists new, changed and removed words, words per
   topic, what is still unreviewed, and any warnings. If a row is wrong, nothing is imported and the
   run's summary names the row and the problem: fix it in the Sheet and run it again.
4. The pull request has a preview link. Look at the new cards there, then merge. A merge goes live.

The Sheet is the editing surface; `src/data/words.json` and `src/data/topics.json` in the repo
are what the site is built from. Words sometimes arrive another way (a batch written by Claude as
its own pull request). The import keeps such words: they are listed in its summary under *In the
repo, not in the Sheet yet* and stay on the site, so editing and importing the Sheet is safe at any
time. To bring them into the Sheet, upload the batch's `durar-new-rows-batch-N.csv` (its rows only,
no header) into the `words` tab with **File → Import → Upload → Append to current sheet**, after
that batch's pull request is merged. `node scripts/export-sheet.mjs out --only slug1,slug2` writes such
a file, and `node scripts/export-sheet.mjs` writes the whole current data as CSV at any time.

### Removing a word

Removing a word breaks its `/word/<slug>` link (shared links and search results) and drops it from
everyone's Library. Prefer fixing a word to removing it. The import keeps rows you deleted unless
**Allow removals** is ticked, and the pull request lists each removal again.

Never change a slug: to the site that is a removal plus a new word.

## The Sheet

One spreadsheet, two tabs. Format the whole `ar`, `example_n_ar` and `name_ar` / `description_ar`
columns as right-to-left (**Format → Direction → Right-to-left**) so Arabic reads naturally.

### Tab `words` (one row per word)

| Column | What goes in it | Example |
| --- | --- | --- |
| `slug` | The word's address: lowercase Latin letters, digits and hyphens. Permanent. | `qaws-quzah` |
| `ar` | The headword **with its diacritics** (required). | نَجْم |
| `translit` | Transliteration, see the style guide below. | `najm` |
| `meaning_1` … `meaning_3` | Short English meanings, the most common first. At least one. | a star |
| `root` | Root letters separated by spaces; hamza as ء (أ is read the same). Empty for a word with no root, which then needs a `rootNote` (see Roots below). | ن ج م |
| `topics` | Topic ids from the `topics` tab, separated by commas. Empty means the whole sea only. | `sky, poetry` |
| `added` | The date the word joins (YYYY-MM-DD). Leave empty on a new row: the import fills in today. Never change it later: Pearl of the Day depends on it. | 2026-10-03 |
| `status` | `draft` or `reviewed` (native-speaker review). Empty means draft. | reviewed |
| `example_1_ar`, `example_1_en`, `example_1_source` | An example sentence, its translation, and who said it if it is a quotation or proverb. 1 to 3 examples. | |
| `etymology`, `etymology_source` | The word's story, in our own words, and the reference it rests on. **Required** for the *Words the world borrowed* topic. | |
| `image` | An illustration id from the illustrations registry (see `docs/ILLUSTRATIONS.md`). Leave empty for most words. | |
| `notes` | Anything for the reviewers. Never shown on the site. | |

### Tab `topics`

`id`, `order`, `name_en`, `name_ar`, `description_en`, `description_ar`, `cover`. The id is the
topic's address (`/sea/<id>`): don't change it. Every topic should reach 20 words; fewer shows as
a warning, not an error.

## Review status

Every word starts as **draft**. A native speaker reads it (headword, diacritics, meanings, the
Arabic of each example) and sets `status` to **reviewed**. Both show on the site for now. Each
import's summary counts the unreviewed words per topic.

## The anatomy of a word

Tapping a headword (or the Letters button, or L) unthreads it into its letters and syllables. It
works from the vowelled headword alone, using the letter table in `src/data/letters.json` (names,
sound hints, and whether each letter joins the next one) and the rules in `shared/anatomy.ts`.

- **Headwords need full vowel marks** for the syllables to come out right. `npm run validate:data`
  runs every headword through the anatomy and lists the words whose syllables are a guess (al-,
  tanwīn, a letter with no mark, or syllables that don't spell the card's transliteration). Those go
  into the native-speaker review.
- **Override** a wrong split with an optional `syllables` field in `words.json`: the beads in reading
  order, each with its letters as written and its sound. A doubled letter may open the next bead:

  ```json
  "syllables": [{ "ar": "الدْ", "tr": "ad" }, { "ar": "دَ", "tr": "da" }, { "ar": "بَ", "tr": "ba" }, { "ar": "رَان", "tr": "rān" }]
  ```

  The beads must use every letter of the headword, in order, or the validator fails. The Sheet has
  no column for it: the import keeps a word's `syllables` as it is.
- **The letter table** is part of the review too: each letter's Arabic and transliterated name, and
  its sound hint for English speakers.

## Roots (Phase 0.9)

Most Arabic words grow from a root of three (sometimes four) letters: كِتَاب *book*, كَاتِب *writer*
and مَكْتَب *desk* all come from ك ت ب, which is about writing. Durar shows each word's root family:
the root's letters and meaning, the other Durar cards from it, and a few well-known relatives.

**On the word** (`src/data/words.json`):

- `root`: the letters, separated by spaces: `"ك ت ب"`. Three or four root letters only: hamza is ء
  (أ is read the same), and a weak letter is و or ي, never ا or ى.
- `rootNote`, for a word with **no** root: a short reason, e.g. *“A loanword, from Persian: Arabic has
  no root for it.”* Loanwords and names that don't grow from an Arabic root get one. A word has a
  `root` or a `rootNote`, never both.
- `rootAt`, only where needed: which letters of the headword are the root's, by position (counting
  from 0, spaces not counted), when the automatic matching in the Root view gets it wrong. In مَكْتَب
  the root is letters 1, 2 and 3: `"rootAt": [1, 2, 3]`. A doubled letter (shadda) may stand for two
  root letters: حُبّ is `[0, 1, 1]`.

`rootNote` and `rootAt` have no Sheet column: the import keeps them. **The Sheet's `root` column does
not keep repo changes**, though: before the next import after a root batch, refresh the Sheet from
the repo (`node scripts/export-sheet.mjs`, then replace the `words` tab), or the import undoes them.

**The registry** (`src/data/roots.json`), one entry per root that a card uses, sorted by address:

```json
{
  "letters": "ك ت ب",
  "meaning": { "en": "writing, and what is written", "ar": "الكتابة وما يُكتب" },
  "relatives": [
    { "ar": "كِتَاب", "translit": "kitāb", "meaning": "book" },
    { "ar": "كَاتِب", "translit": "kātib", "meaning": "writer" }
  ],
  "sources": ["Hans Wehr", "Lane"]
}
```

- `meaning`: what the root is about, in English and Arabic, **in our own words**. Dictionaries are
  references, never copied.
- `relatives`: 2 to 4 well-known words from the root, vowelled, transliterated like the cards, with a
  short meaning. Not Durar cards: cards with the root join the family by themselves (and can be
  tapped). Choose words a learner meets, not rare ones. A root with no other well-known words
  (رَذَاذ, *drizzle*) lists fewer, even none (`[]`), rather than rare ones; each batch names them.
- `sources`: the dictionaries checked, from Lane, Lisān al-ʿArab, al-Muʿjam al-Wasīṭ and Hans Wehr.
- **Addresses:** a root's page is `/root/<letters>`, each letter spelled in plain a–z with the dotted
  letters doubled so no two roots share one: ك ت ب → `k-t-b`, ص ب ر → `ss-b-r`, ح ب ب → `hh-b-b`,
  ع ش ق → `e-sh-q` (ʿayn is e), أ م ل → `a-m-l` (hamza is a). Only roots with 3 or more entries
  (cards plus relatives) get a page, so there are no thin pages.

**Review:** roots arrive in batches of about 100 words, one pull request each, checked against the
dictionaries above, with the uncertain items listed at the top of the pull request. A merge is the
approval. `npm run validate:data` checks the format, the sorting, that relatives aren't cards, and
that `rootAt` points at letters that can stand for the root's. Until the last batch, the words and
roots still to do are counted as warnings; the last batch makes them errors
(`ROOTS_COMPLETE` in `scripts/lib/root-schema.mjs`).

## Voice (pronunciation audio)

Every headword and example sentence has audio, made once by Amazon Polly in CI and served from
img.durar.space (docs/OPERATIONS.md, Voice). Nothing to do for a new or edited word: the pull
request's CI makes its audio, and the check fails if any word or sentence has none.

When a word or sentence is read wrong, add a `say` fix in `src/data/words.json` (the Sheet has no
column for it; an import keeps it while the sentence is unchanged):

| Fix | Example | Use it when |
| --- | --- | --- |
| `"say": { "ar": "…" }` | `"say": { "ar": "مَرْسَى" }` | A different spelling for the voice only, e.g. more vowel marks, or no tanwīn on a headword read in pause. The site still shows `ar`. |
| `"say": { "ipa": "…" }` | `"say": { "ipa": "marsaː" }` | The exact sounds, when no spelling works. |
| `"say": { "take": 2 }` | | Same text, new recording (the file just came out badly). Bump it again for another take. |
| `"ipaWords": { "…": "…" }` (inside a sentence's `say`) | `"ipaWords": { "الْقَلَمُ": "ʔalqalamu" }` | One word of a sentence read wrong whatever its marks (Zayd's Gulf "g" for ق, wrong vowels). The key is the word exactly as in `say.ar`; only that word gets the exact sounds, so the rest of the sentence and its word light stay as they are. |

IPA for Polly's Arabic: `q` ق, `ðˤ` ظ, `dˤ` ض, `sˤ` ص, `tˤ` ط, `ħ` ح, `ʕ` ع, `ʔ` hamza (and a sentence's opening
`al-`), `x` خ, `ɣ` غ, `ʃ` ش, `θ` ث, `ð` ذ, `d͡ʒ` ج; vowels `a i u`, long `aː iː uː`
([Amazon's table](https://docs.aws.amazon.com/polly/latest/dg/ph-table-arabic.html)).

`say` goes on the word (headword) or on one example (that sentence). Changing it gives the audio a
new file name, so CI makes it again; nothing has to be deleted. `npm run voice -- --spot-check`
lists the headwords most likely to be misread (shadda, hamza, al-, tanwīn, madda, phrases).

**Sentences are read from a fully vowelled copy.** Without tashkeel the voice guesses the vowels and
gets many wrong, so every example carries `"say": { "ar": "…" }`: the same sentence with every mark
(case endings included), and the last word in pause (sukūn on its last letter; `ـًا` stays). Only
marks are added, never letters, unless a word needs a spelling fix like a headword's. A new or
changed sentence needs one too; `npm run validate:data` warns when it's missing. Sentences are read
at 90% of the normal rate (`SENTENCE_RATE` in shared/audio.ts), headwords at the normal rate.

## Style guide

**Tone.** Durar is calm and a little poetic, never cute. Write for a curious adult who loves
language. No exclamation marks, no emoji.

**Headword.** Fully voweled where it matters (at least the vowels a learner could get wrong). The
`ta marbuta` stays (ة). Prefer the singular, the dictionary form.

**Meanings.** Lowercase, no final full stop, a few words each. The common meaning first, then the
figurative one: *"a large, flawless pearl"*, *"something rare and precious; the finest of its
kind"*. One meaning is fine; three is the most.

**Topic, first meaning and first example agree.** The Pearl of the Day email and the cards show the
word's first topic, its first meaning and its first example together, so the three must fit. When a
word is in a topic for one of its senses (عُود in *Flowers & scent* for agarwood, not the lute), that
sense goes first and the first example shows it. When the topic comes only through a phrase (a star
name such as *dhanab al-dajājah*, or *qindīl al-baḥr*), keep the plain meaning first, add the phrase
as a later meaning and make the first example about it.

**Examples.** One sentence each, at most about twelve Arabic words, natural Modern Standard Arabic
that shows the word in a typical setting. One good example beats three. Diacritics in examples are
optional; add them where a reader might stumble. The English is a natural translation, not a gloss.
A quotation or proverb gets a `source` (the poet's name, or *proverb*). Quote classical poetry only
(well out of copyright), and only a line or two.

**Transliteration.** Lowercase, words separated by single spaces:

| Sound | Write | Sound | Write |
| --- | --- | --- | --- |
| long vowels | ā ī ū | ʿayn ع | ʿ (U+02BF) |
| ح ص ض ط ظ | ḥ ṣ ḍ ṭ ẓ | hamza ء | ʾ (U+02BE) |
| خ غ ش ث ذ | kh gh sh th dh | ة at the end | ah |
| doubled letter (shadda) | write it twice | the article ال | *al* and a space: *al jabr* |

No apostrophes, no capitals, no hyphens. The validator rejects anything else.

**Etymology.** Two or three plain sentences: the Arabic source word and what it meant, the route it
travelled (often through Medieval Latin, Spanish or Italian), and what it means now. Record the
reference in `etymology_source` (a dictionary entry or a book, with enough detail to find it).

**When to add an image.** Only where a picture adds something a sentence can't: a flower, a star
or constellation, a creature, an instrument. Not for feelings or abstract words. The style is fine
ink or engraving line art (decision 5); the pipeline restyles it to the water palette.

## Licensing (decision 8)

- **Original writing only.** Meanings, examples and etymologies are written fresh for Durar.
  Dictionaries and lexicons (Lane, Hans Wehr, Lisān al-ʿArab, the OED, Wiktionary…) are references
  to check against, never text to copy, even with a credit. Some, like Wiktionary (CC BY-SA), would
  force their licence on the whole site.
- **Every etymology and every star-name claim records its source** in `etymology_source`.
- **Quotations** are limited to classical Arabic poetry and proverbs, attributed in the example's
  `source`.
- **Images** are public-domain or CC0 only, from the illustrations registry, each with its credit
  and licence; the Credits page lists them all. No photos.
- **Music** is credited on the Credits page as well.
