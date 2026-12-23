import { asProgress, isDue, mergeProgress, returnsIn, returnsInAr, review, type Direction, type Progress } from '../../shared/mastery';
import { accountsMode } from '../account/backend';
import { bootAccounts, useAccount } from '../account/store';
import { PROGRESS_KEY, PROGRESS_OUTBOX_KEY, SEA_DEPTH_KEY } from '../account/storageKeys';
import { topicSlugs } from '../lib/topics';
import { tNow } from '../lib/uiLang';
import { WORDS } from '../lib/words';
import { useProgress } from '../state/progress';
import { swipeHook, UNDO_MS, useDurar, type SwipeEvent } from '../state/store';
import { isFresh, knownShare, metEveryPearl, planOrder, seaDeepening, settleOrder } from './queue';

/**
 * The progress engine (lazy chunk). Signed in, progress lives in the database: each swipe is shown
 * at once and sent to the server's review rules (record_reviews) in short batches, with keepalive
 * and a quiet retry when offline; the server's answer then replaces the local copy. Signed out, it
 * lives in this browser only. On sign-in the browser copy merges into the account (the latest
 * review of each word wins; it counts on The Deep only from its next review) and is then cleared.
 */

const LIVE = WORDS.map((w) => w.slug);
/** Browser copy cap (the word list is far smaller). */
const GUEST_CAP = 2000;
const BATCH_MS = 700;

type PMap = Record<string, Progress>;

// ---------------------------------------------------------------------------------------------
// Browser storage. Every read and write is wrapped: private mode must never break the site.

interface Guest {
  seed: string;
  items: Progress[];
}

const newSeed = () => Math.random().toString(36).slice(2, 10);

function readJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: progress just won't outlive this visit */
  }
}

const rows = (v: unknown): Progress[] => (Array.isArray(v) ? v.map(asProgress).filter((p): p is Progress => p !== null) : []);

function readGuest(): Guest {
  const v = readJson(PROGRESS_KEY) as { seed?: unknown; items?: unknown } | null;
  return { seed: typeof v?.seed === 'string' ? v.seed : newSeed(), items: rows(v?.items) };
}

function writeGuest(seed: string, map: PMap) {
  const items = Object.values(map)
    .sort((a, b) => b.lastReviewedAt.localeCompare(a.lastReviewedAt))
    .slice(0, GUEST_CAP);
  writeJson(PROGRESS_KEY, { v: 1, seed, items });
}

interface Swipe {
  slug: string;
  dir: Direction;
  /** Date.now() before which it isn't sent, so “Undo” can still take it back. Not stored. */
  hold?: number;
}

const swipes = (v: unknown): Swipe[] =>
  Array.isArray(v)
    ? v.filter((x): x is Swipe => typeof x?.slug === 'string' && (x.dir === 'known' || x.dir === 'learning')).map(({ slug, dir }) => ({ slug, dir }))
    : [];

/** Unsent work left by an earlier visit for this account: merge rows (`items`) and swipes (`reviews`). */
function readOutbox(userId: string): { items: Progress[]; reviews: Swipe[] } {
  const v = readJson(PROGRESS_OUTBOX_KEY) as { user?: unknown; items?: unknown; reviews?: unknown } | null;
  return v?.user === userId ? { items: rows(v.items), reviews: swipes(v.reviews) } : { items: [], reviews: [] };
}

// ---------------------------------------------------------------------------------------------
// State

/** Signed-in user id, or null for this browser. `undefined` until the first load. */
let owner: string | null | undefined;
let seed = '';
/** Words whose box already moved this visit: in-session comebacks never move it again. */
const counted = new Set<string>();
/** New words shown since the last due one (keeps the 1-in-3 rhythm across rebuilds). */
let sinceDue = 0;
let loading: Promise<void> | null = null;

const set = useProgress.setState;
const map = () => useProgress.getState().map;

// ---------------------------------------------------------------------------------------------
// Saving (signed in): optimistic, batched, retried quietly. Merged browser rows go first (once),
// then swipes, in order, through the server's review rules.

const outbox = new Map<string, Progress>();
const pending: Swipe[] = [];
let timer = 0;
let retry = 0;

function persistOutbox() {
  if (owner)
    writeJson(
      PROGRESS_OUTBOX_KEY,
      outbox.size || pending.length ? { user: owner, items: [...outbox.values()], reviews: pending.map(({ slug, dir }) => ({ slug, dir })) } : null,
    );
}

/** A swipe waits out its Undo time (decision 4) before it goes to the server. */
function queueReview(s: Swipe) {
  pending.push({ ...s, hold: Date.now() + UNDO_MS });
  persistOutbox();
  schedule(UNDO_MS + BATCH_MS);
}

function schedule(ms: number) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flush(), ms);
}

/** How many swipes at the front of the queue are past their Undo time (all of them when forced). */
function ready(force: boolean): number {
  if (force) return pending.length;
  const now = Date.now();
  const held = pending.findIndex((p) => (p.hold ?? 0) > now);
  return held < 0 ? pending.length : held;
}

/** Sends what's waiting. `force`: leaving the page, going offline-to-online or switching account. */
async function flush(force = false) {
  window.clearTimeout(timer);
  if (!owner || (!outbox.size && !pending.length)) return;
  const user = owner;
  const batch = [...outbox.values()];
  const sent = pending.splice(0, Math.min(100, ready(force))).map(({ slug, dir }) => ({ slug, dir }));
  if (!batch.length && !sent.length) {
    // Only swipes still inside their Undo time: come back when the first one is free to go.
    schedule(Math.max(0, (pending[0]?.hold ?? 0) - Date.now()) + 50);
    return;
  }
  outbox.clear();
  let merged = false;
  try {
    const backend = await bootAccounts();
    if (!backend || useAccount.getState().user?.id !== user) throw new Error('not signed in');
    if (batch.length) await backend.saveProgress(batch);
    merged = true;
    if (sent.length) {
      const result = await backend.recordReviews(sent);
      // The server has the last word, unless a newer swipe of that word is still on its way.
      if (owner === user) {
        const next = { ...map() };
        for (const p of result) if (!pending.some((x) => x.slug === p.slug)) next[p.slug] = p;
        set({ map: next });
      }
    }
    retry = 0;
    if (pending.length && owner === user) schedule(0);
  } catch {
    // Put back what wasn't saved and try again later. A merge row replaced by a newer one meanwhile stays replaced.
    if (!merged) for (const p of batch) if (!outbox.has(p.slug)) outbox.set(p.slug, p);
    pending.unshift(...sent);
    retry = Math.min(Math.max(retry * 2, 2000), 60_000);
    if (owner === user) schedule(retry);
  } finally {
    if (owner === user) persistOutbox();
  }
}

// ---------------------------------------------------------------------------------------------
// Loading and merging

async function load() {
  // Unsaved rows belong to whoever was signed in; they wait in storage under that account.
  window.clearTimeout(timer);
  outbox.clear();
  pending.length = 0;
  if (accountsMode !== 'off' && useAccount.getState().status === 'loading') await bootAccounts();
  const { status, user } = useAccount.getState();
  let next: PMap = {};
  if (status === 'signed-in' && user) {
    const backend = await bootAccounts();
    try {
      for (const p of (await backend?.listProgress()) ?? []) next[p.slug] = p;
    } catch (e) {
      console.warn('Durar: could not load progress.', e);
    }
    owner = user.id;
    seed = user.id;
    // Merge: anything this browser holds (as a guest, or unsaved from an earlier visit) that is
    // newer than the account's copy wins, and is saved to the account.
    const guest = readGuest().items;
    const left = readOutbox(user.id);
    for (const p of [...left.items, ...guest]) {
      if (mergeProgress(next[p.slug], p) === p) {
        next[p.slug] = p;
        outbox.set(p.slug, p);
      }
    }
    // Swipes not yet sent: shown as they will be, and sent again.
    for (const sw of left.reviews) {
      next[sw.slug] = review(sw.slug, next[sw.slug], sw.dir, Date.now());
      pending.push(sw);
    }
    persistOutbox();
    if (guest.length) writeJson(PROGRESS_KEY, null);
    if (outbox.size || pending.length) void flush();
  } else {
    owner = null;
    const g = readGuest();
    seed = g.seed;
    for (const p of g.items) next[p.slug] = mergeProgress(next[p.slug], p)!;
  }
  // Swipes made while this was loading still count.
  set({ map: next, loaded: true });
  const early = swipeHook.early.splice(0);
  for (const e of early) record(e, false);
  rebuild();
  const deep = seaDeepening(knownShare(LIVE, map()));
  set({ deep });
  writeJson(SEA_DEPTH_KEY, deep);
}

function reload() {
  loading = load().finally(() => {
    loading = null;
  });
  return loading;
}

/** Recomputes the whole queue behind the focused card. */
function rebuild() {
  const { order } = useDurar.getState();
  const returning = NONE;
  const now = Date.now();
  const { topic } = useDurar.getState();
  // The chosen topic's words only: its queue has its own new and due words.
  const next = planOrder({ slugs: topicSlugs(topic), progress: map(), order, returning, seed, now, sinceDue });
  useDurar.setState({ order: next });
  set({ metAll: metEveryPearl(next, map(), returning, now) });
}

// ---------------------------------------------------------------------------------------------
// Swipes

/**
 * There are no in-session returns any more: without a “still learning” gesture (Phase 0.9,
 * decision 3), every word comes back on its normal schedule. The queue keeps the parameter.
 */
const NONE: ReadonlySet<string> = new Set();

/** The last “I know it” and the word as it was before it, so “Undo” can put it back. */
let lastRecord: { slug: string; prev: Progress | undefined; moved: boolean } | null = null;

/** Applies the box rules to one swipe and saves it. */
function record(e: SwipeEvent, announce = true) {
  const prev = map()[e.slug];
  const moves =
    !e.returning &&
    (e.dir === 'known' ? !counted.has(e.slug) && isFresh(prev, e.at) : !counted.has(e.slug) || (prev?.box ?? 1) > 1);
  lastRecord = { slug: e.slug, prev, moved: moves };
  let p = prev;
  if (moves) {
    counted.add(e.slug);
    p = review(e.slug, prev, e.dir, e.at);
    set({ map: { ...map(), [e.slug]: p } });
    if (owner) queueReview({ slug: e.slug, dir: e.dir });
    else writeGuest(seed, map());
  }
  if (announce && p) {
    const when = returnsIn(p, e.at);
    // A known word that isn't due stays where it is (and doesn't count on The Deep until it is).
    // In the app's Arabic, in Arabic (the owner, 23 Dec 2026); the website is always English.
    const whenAr = returnsInAr(p, e.at);
    const text = moves
      ? tNow(`Marked known · returns ${when}`, `معروفة · تعود ${whenAr}`)
      : p.box > 1
        ? tNow(`Already in the deep · returns ${when}`, `في الأعماق من قبل · تعود ${whenAr}`)
        : tNow(`Not due yet · back ${when}`, `لم يحن موعدها · تعود ${whenAr}`);
    set((s) => ({ note: { text, id: s.note.id + 1 } }));
  }
}

function onSwipe(e: SwipeEvent) {
  if (loading || owner === undefined) {
    swipeHook.early.push(e);
    return;
  }
  const next = useDurar.getState().order[0];
  const nextProgress = map()[next];
  record(e);
  settle();
  if (!nextProgress) sinceDue++;
  else if (isDue(nextProgress, now())) sinceDue = 0;
}

const now = () => Date.now();

function settle() {
  const t = now();
  const settled = settleOrder(useDurar.getState().order, map(), NONE, t);
  useDurar.setState({ order: settled });
  set({ metAll: metEveryPearl(settled, map(), NONE, t) });
}

/**
 * “Undo” (decision 4): the word goes back to how it was. Its review is still waiting out its hold,
 * so it's simply dropped and the server never sees it. (Only if the page was hidden or closed within
 * those seconds has it already gone; then the server's copy stands.)
 */
function onUndo(slug: string) {
  const r = lastRecord;
  if (!r || r.slug !== slug) return;
  lastRecord = null;
  if (r.moved) {
    counted.delete(slug);
    const next = { ...map() };
    if (r.prev) next[slug] = r.prev;
    else delete next[slug];
    set({ map: next });
    if (owner) {
      const i = pending.map((p) => p.slug).lastIndexOf(slug);
      if (i >= 0) pending.splice(i, 1);
      persistOutbox();
    } else writeGuest(seed, map());
  }
  set((s) => ({ note: { text: 'Undone', id: s.note.id + 1 } }));
  settle();
}

// ---------------------------------------------------------------------------------------------
// Public

let started = false;

export async function start() {
  if (started) return loading ?? undefined;
  started = true;
  await reload();
  swipeHook.after = onSwipe;
  swipeHook.undo = onUndo;
  // A new topic gets its own queue.
  useDurar.subscribe((s, prev) => {
    if (s.topic !== prev.topic && !loading) rebuild();
  });
  // Sign-in (any route: password, Google, an email link), sign-out and account deletion.
  useAccount.subscribe((s) => {
    const id = s.status === 'signed-in' ? (s.user?.id ?? null) : s.status === 'signed-out' ? null : undefined;
    if (id === undefined || id === owner) return;
    void flush(true).then(reload);
  });
  window.addEventListener('online', () => void flush());
  // Leaving the page: send everything waiting, Undo time or not (the requests use keepalive).
  window.addEventListener('pagehide', () => void flush(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush(true);
  });
}

/** Clears progress everywhere: the account (if signed in) and this browser. Saved pearls stay. */
export async function reset() {
  if (loading) await loading;
  if (owner) {
    const backend = await bootAccounts();
    if (!backend) throw new Error('network: accounts backend unavailable');
    window.clearTimeout(timer);
    outbox.clear();
    pending.length = 0;
    await backend.resetProgress();
    writeJson(PROGRESS_OUTBOX_KEY, null);
  }
  writeJson(PROGRESS_KEY, null);
  if (!owner) seed = newSeed();
  counted.clear();
  set({ map: {}, deep: 0 });
  writeJson(SEA_DEPTH_KEY, null);
  rebuild();
}
