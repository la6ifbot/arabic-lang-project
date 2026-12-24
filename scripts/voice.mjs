// Word and sentence audio (Phase 0.8): Amazon Polly reads every headword and example sentence once,
// and the MP3s go to img.durar.space/audio/<voice>/ under content-hashed names (shared/audio.ts).
//   • `npm run voice -- --upload` (CI, on every pull request and on main) makes only what the host
//     doesn't have yet and uploads it (write-once). A new or changed word costs a few characters.
//   • `npm run voice -- --check` fails if any word or sentence has no audio there.
//   • `npm run voice -- --spot-check` lists the headwords to listen to first (.voice/spot-check.md).
//   • `npm run voice -- --only=durrah,bahr` (with the Polly key set) saves those words' audio to
//     .voice/ to listen to locally.
// To remake one word's audio (a bad take), give it "say": { "take": 2 } in words.json; see docs/CONTENT.md.
// Each sentence also gets its word timings beside its audio (<hash>.words.json, shared/audio.ts
// `wordTimes`): the iPhone app lights the word being read. Polly bills them like audio, per character.
// Each word of a card's sentence also gets its own audio (`sentenceWordJobs`): the iPhone app says a tapped word.
// The iPhone app's words to learn (src/data/learn.json) get audio too, read like a headword (`learnJobs`).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO_REGION, VOICE, VOICE_PICKED, sentenceWords, speech, timesKey, wordSpeech, wordTimes } from '../shared/audio.ts';
import { IMAGE_ORIGIN } from '../shared/site.ts';
import { checkOnHost, headOnHost, pool, putOnce, s3 } from './lib/image-host.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.voice');
/** Polly's list prices in USD per million characters (eu-central-1). */
const PRICE_PER_MILLION = { neural: 16, standard: 4 };

/** Every file the site needs: [{ key, ssml, chars, slug, what }]. Shared files (same text) appear once. */
export function speechJobs(words) {
  const seen = new Map();
  for (const w of words) {
    const s = wordSpeech(w);
    const add = (sp, what) => seen.has(sp.key) || seen.set(sp.key, { ...sp, slug: w.slug, what });
    add(s.word, 'word');
    s.examples.forEach((sp, i) => add(sp, `example ${i + 1}`));
  }
  return [...seen.values()];
}

/**
 * Every word to learn's audio (the iPhone app's Words to learn, src/data/learn.json; the owner, 9 Dec 2026:
 * a way to say each word), read like a headword: [{ key, ssml, chars, text, slug, what }]. A word
 * read the same as another file shares it.
 */
export function learnJobs(learn) {
  const seen = new Map();
  for (const [slug, list] of Object.entries(learn))
    for (const g of list) {
      const sp = speech({ ar: g.ar });
      if (!seen.has(sp.key)) seen.set(sp.key, { ...sp, slug, what: `learn ${g.ex + 1}` });
    }
  return [...seen.values()];
}

/**
 * Every sentence's word timings (shared/audio.ts `wordTimes`): [{ key, ssml, text, chars, slug, what }],
 * keyed beside the sentence's audio. Polly bills them like audio, per character (the owner agreed, 9 Dec 2026).
 */
export function timesJobs(words) {
  return speechJobs(words)
    .filter((j) => j.what.startsWith('example'))
    .map((j) => ({ ...j, key: timesKey(j.key) }));
}

/** Every word of every card's sentence (its first example: the one on the card), said by itself for the iPhone app. */
export function sentenceWordJobs(words) {
  return words.flatMap((w) => sentenceWords(w.examples[0]).map((sp, i) => ({ ...sp, slug: w.slug, what: `sentence word ${i + 1}` })));
}

/** What a voice tends to misread in a headword (decision 3), tested on the vowelled spelling. */
const RISKS = [
  ['shadda', /\u0651/],
  ['hamza after the first letter', /[\u0600-\u06FF][\u064B-\u0652]*[ءأإؤئ]/],
  ['al- (sun or moon letter)', /(^|\s)ال/],
  ['tanwīn', /[\u064B-\u064D]/],
  ['madda', /آ/],
  ['alif maqṣūra', /ى/],
  ['two or more words', /\s/],
];

/**
 * The headwords to listen to first: two or more risks, or one of the rarer ones (hamza inside the
 * word, tanwīn, madda, a phrase). Written to the report by `npm run voice -- --spot-check`.
 */
export function spotCheck(words) {
  const rare = new Set(['hamza after the first letter', 'tanwīn', 'madda', 'two or more words']);
  return words
    .map((w) => ({ slug: w.slug, ar: w.ar, translit: w.translit, why: RISKS.filter(([, re]) => re.test(w.ar)).map(([name]) => name) }))
    .filter((r) => r.why.length >= 2 || r.why.some((k) => rare.has(k)));
}

export const cost = (chars, engine = VOICE.engine) => (chars / 1e6) * PRICE_PER_MILLION[engine];

async function polly() {
  const accessKeyId = process.env.POLLY_AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.POLLY_AWS_SECRET_ACCESS_KEY;
  if (!accessKeyId || !secretAccessKey) return null;
  const { PollyClient, SynthesizeSpeechCommand } = await import('@aws-sdk/client-polly');
  const client = new PollyClient({ region: AUDIO_REGION, credentials: { accessKeyId, secretAccessKey } });
  const ask = async (ssml, format) => {
    const r = await client.send(
      new SynthesizeSpeechCommand({
        Engine: VOICE.engine,
        VoiceId: VOICE.name,
        OutputFormat: format,
        TextType: 'ssml',
        Text: ssml,
        ...(format === 'json' ? { SpeechMarkTypes: ['word'] } : { SampleRate: VOICE.engine === 'neural' ? '24000' : '22050' }),
      }),
    );
    return Buffer.from(await r.AudioStream.transformToByteArray());
  };
  return {
    synth: (ssml) => ask(ssml, 'mp3'),
    /** Polly's word speech marks for the same SSML: one JSON object per line. */
    marks: async (ssml) =>
      (await ask(ssml, 'json'))
        .toString('utf8')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => JSON.parse(l)),
  };
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  const words = JSON.parse(readFileSync(join(ROOT, 'src/data/words.json'), 'utf8'));
  const chosen = only ? words.filter((w) => only.includes(w.slug)) : words;
  const learn = JSON.parse(readFileSync(join(ROOT, 'src/data/learn.json'), 'utf8'));
  const headwordsAndSentences = speechJobs(chosen);
  const made = new Set(headwordsAndSentences.map((j) => j.key));
  const learnt = learnJobs(only ? Object.fromEntries(only.map((s) => [s, learn[s] ?? []])) : learn).filter((j) => !made.has(j.key));
  const jobs = [...headwordsAndSentences, ...learnt, ...sentenceWordJobs(chosen)];
  const timed = timesJobs(chosen);
  const total = jobs.reduce((n, j) => n + j.chars, 0);
  console.log(`voice: ${VOICE.name} (${VOICE.engine}), ${jobs.length} files, ${total} characters (about $${cost(total).toFixed(2)} to make them all).`);

  if (args.includes('--spot-check')) {
    const list = spotCheck(words);
    const urls = new Map(words.map((w) => [w.slug, `${IMAGE_ORIGIN}/${wordSpeech(w).word.key}`]));
    const md = [
      `# Voice spot-check (${list.length} words, ${VOICE.name})`,
      '',
      'Headwords a voice is most likely to misread. Tap **play**, and list any that sound wrong.',
      '',
      '| Word | | Why | Listen |',
      '|---|---|---|---|',
      ...list.map((r) => `| ${r.ar} | ${r.translit} | ${r.why.join(', ')} | [play](${urls.get(r.slug)}) |`),
    ].join('\n');
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'spot-check.md'), md + '\n');
    console.log(`voice: ${list.length} words to spot-check, written to .voice/spot-check.md`);
    return;
  }

  if (!VOICE_PICKED && (args.includes('--check') || args.includes('--upload'))) {
    console.log('voice: the voice is not picked yet (VOICE_PICKED in shared/audio.ts), so CI makes and checks no audio.');
    return;
  }

  if (args.includes('--check')) {
    const all = [...jobs, ...timed];
    const { missing, noCors } = await checkOnHost(all.map((j) => j.key));
    // The word timings are fetched by the app's page, which needs the host's CORS headers.
    if (noCors.length) console.warn(`voice: ${noCors.length} file(s) are served without CORS headers (fine for <audio>, not for the word timings).`);
    if (missing.length) {
      const byKey = new Map(all.map((j) => [j.key, j]));
      console.error(`voice: ${missing.length} file(s) missing on the host, e.g.:`);
      for (const k of missing.slice(0, 10)) console.error(`  ${byKey.get(k).slug} (${byKey.get(k).what}): ${k}`);
      console.error('CI makes them with `npm run voice -- --upload` once the POLLY_AWS_* secrets are set.');
      process.exit(1);
    }
    console.log('voice: every word and sentence has audio, and every sentence its word timings and its words one by one.');
    return;
  }

  const p = await polly();
  if (!p) {
    console.warn('voice: no Polly key (POLLY_AWS_ACCESS_KEY_ID / POLLY_AWS_SECRET_ACCESS_KEY); nothing made.');
    return;
  }
  const times = async (j) => {
    const t = wordTimes(j.ssml, j.text, await p.marks(j.ssml));
    if (!t.t) console.warn(`voice: ${j.slug} (${j.what}): Polly's word marks don't match its words; it plays without the light.`);
    return JSON.stringify(t);
  };

  if (args.includes('--upload')) {
    const { missing } = await headOnHost([...jobs, ...timed].map((j) => j.key));
    const todo = jobs.filter((j) => missing.includes(j.key));
    const todoTimes = timed.filter((j) => missing.includes(j.key));
    const client = await s3();
    let chars = 0;
    await pool(todo, 4, async (j) => {
      await putOnce(client, j.key, await p.synth(j.ssml), 'audio/mpeg');
      chars += j.chars;
    });
    await pool(todoTimes, 4, async (j) => {
      await putOnce(client, j.key, await times(j), 'application/json');
      chars += j.chars;
    });
    console.log(`voice: made ${todo.length} audio and ${todoTimes.length} word-timing file(s), ${chars} characters billed (about $${cost(chars).toFixed(4)}).`);
    return;
  }

  mkdirSync(OUT, { recursive: true });
  const name = (j) => `${j.slug}-${j.what.replaceAll(' ', '')}`;
  for (const j of jobs) writeFileSync(join(OUT, `${name(j)}.mp3`), await p.synth(j.ssml));
  for (const j of timed) writeFileSync(join(OUT, `${name(j)}.words.json`), await times(j));
  console.log(`voice: saved ${jobs.length} audio and ${timed.length} word-timing file(s) to .voice/`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
}
