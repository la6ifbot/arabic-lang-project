/**
 * HTTP handlers for Pearl of the Day email, written against the standard Request/Response API so
 * they run unchanged on Vercel and in tests. Dependencies are injected (see deps.ts).
 */
import { pickRevisit } from '../shared/mastery.js';
import { addDays, amsterdamDate, amsterdamHour, pearlForDate } from '../shared/pearlOfTheDay.js';
import type { Config } from './config.js';
import type { EmailMessage, EmailSender } from './email/types.js';
import { renderAlert } from './email/alert.js';
import { renderDigest } from './email/digest.js';
import { KIND, renderReports } from './email/reports.js';
import { renderConfirmation, renderDaily, type EmailWord } from './email/templates.js';
import { REPORT_KINDS, type DayHealth, type ReportKind, type RevisitCandidate, type Store } from './store.js';
import { describeError } from './errors.js';
import { ipHash, randomToken, sameSecret, sha256, unsubscribeToken, verifyUnsubscribeToken } from './tokens.js';

export interface AccountUser {
  id: string;
  email: string | null;
  /** True when the address was verified by the identity provider (e.g. Google). */
  emailVerifiedByProvider: boolean;
}

export interface Deps {
  config: Config;
  store: Store;
  mailer: EmailSender;
  words: EmailWord[];
  /** Resolves a Supabase access token to its user, or null. */
  verifyUser(accessToken: string): Promise<AccountUser | null>;
  /** Asks Cloudflare whether a Turnstile token is valid (only called when a secret is configured). */
  verifyTurnstile(token: string, ip: string | null): Promise<boolean>;
  now(): Date;
  sleep(ms: number): Promise<void>;
  log(...args: unknown[]): void;
}

/** Logs a failure and records it, scrubbed, in the error log. Never throws. */
export async function reportError(deps: Pick<Deps, 'store' | 'log'>, source: string, e: unknown): Promise<void> {
  deps.log(`${source}:`, e);
  const { code, message } = describeError(e);
  await deps.store.logError(source, code, message).catch((err) => deps.log('error log: could not record', err));
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

const EMAIL = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]{2,}$/;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && EMAIL.test(e) ? e : null;
}

async function readBody(req: Request): Promise<Record<string, string>> {
  const type = req.headers.get('content-type') ?? '';
  try {
    if (type.includes('application/json')) return ((await req.json()) ?? {}) as Record<string, string>;
    const text = await req.text();
    return Object.fromEntries(new URLSearchParams(text));
  } catch {
    return {};
  }
}

/** In sandbox mode only allow-listed recipients are ever emailed. */
export function mayEmail(config: Config, to: string): boolean {
  if (config.emailMode === 'dry-run') return false;
  if (config.emailMode === 'sandbox') return config.sandboxTo.includes(to.toLowerCase());
  return true;
}

function unsubscribeLinks(config: Config, subscriberId: string) {
  const token = unsubscribeToken(subscriberId, config.tokenSecret);
  return {
    page: `${config.siteUrl}/unsubscribe?token=${encodeURIComponent(token)}`,
    // RFC 8058 one-click: mail apps POST “List-Unsubscribe=One-Click” to this URL.
    oneClick: `${config.siteUrl}/api/unsubscribe?token=${encodeURIComponent(token)}`,
  };
}

function listUnsubscribeHeaders(oneClick: string): Record<string, string> {
  return { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}

// ---------------------------------------------------------------------------------------------
// POST /api/subscribe  { email, website?, turnstile? }   (website is a honeypot: humans never fill it)

export async function handleSubscribe(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  const { config, store } = deps;
  const body = await readBody(req);
  // Every anonymous caller gets the same answer, whether or not the address is already known.
  const generic = json(200, { ok: true, status: 'check_inbox' });

  if (body.website) {
    deps.log('subscribe: honeypot filled, ignoring');
    return generic;
  }
  const email = normalizeEmail(body.email);
  if (!email) return json(400, { error: 'invalid_email' });

  // Signed in with the same address? Link the account; skip opt-in if the provider verified it.
  let user: AccountUser | null = null;
  const auth = req.headers.get('authorization');
  if (auth?.startsWith('Bearer ')) user = await deps.verifyUser(auth.slice(7)).catch(() => null);
  const own = user && user.email?.toLowerCase() === email ? user : null;

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';

  // Turnstile: anyone not signed in with this address proves they're a person (the account did at sign-up).
  if (config.turnstileSecret && !own) {
    const token = typeof body.turnstile === 'string' ? body.turnstile : '';
    const ok = token.length > 0 && token.length <= 2048 && (await deps.verifyTurnstile(token, ip === 'unknown' ? null : ip).catch(() => false));
    if (!ok) {
      deps.log('subscribe: turnstile check failed');
      return json(403, { error: 'captcha_failed' });
    }
  }
  const token = randomToken();
  const { outcome, subscriberId } = await store.request({
    email,
    ipHash: own ? null : ipHash(ip, config.tokenSecret),
    userId: own?.id ?? null,
    verified: !!own?.emailVerifiedByProvider,
    tokenHash: sha256(token),
  });

  if (outcome === 'rate_limited') return json(429, { error: 'rate_limited' }, { 'Retry-After': '3600' });

  if (outcome === 'send_confirmation' && subscriberId) {
    if (mayEmail(config, email)) {
      const links = unsubscribeLinks(config, subscriberId);
      const confirmUrl = `${config.siteUrl}/subscribe/confirm?token=${encodeURIComponent(token)}`;
      const r = renderConfirmation({ confirmUrl, siteUrl: config.siteUrl, unsubscribeUrl: links.page, contactEmail: config.contactEmail });
      try {
        await deps.mailer.send({ to: email, from: config.from, replyTo: config.replyTo, ...r, headers: listUnsubscribeHeaders(links.oneClick) });
      } catch (e) {
        await reportError(deps, 'subscribe:confirmation-email', e);
      }
    } else {
      deps.log(`subscribe: ${config.emailMode} mode, not emailing a non-allow-listed address`);
    }
  }

  // Account holders asking about their own address may learn its state.
  if (own) return json(200, { ok: true, status: outcome === 'confirmed' ? 'confirmed' : 'check_inbox' });
  return generic;
}

// ---------------------------------------------------------------------------------------------
// POST /api/report  { slug, kind, note?, lang?, source?, website? }   (website is a honeypot)
// A report on a card (the owner, 23 Dec 2026: "a little report button for the card or a flag so they report
// something is not correct so we can fix it"). Anonymous; the owner gets the new ones by email each morning.

const NOTE_MAX = 500;

export async function handleReport(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  const { config, store } = deps;
  const body = (await readBody(req)) as Record<string, unknown>;
  if (body.website) {
    deps.log('report: honeypot filled, ignoring');
    return json(200, { ok: true });
  }
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!deps.words.some((w) => w.slug === slug)) return json(400, { error: 'invalid_word' });
  const kind = REPORT_KINDS.find((k) => k === body.kind) as ReportKind | undefined;
  if (!kind) return json(400, { error: 'invalid_kind' });
  // Plain text only: no control characters, and at most NOTE_MAX characters.
  const note =
    typeof body.note === 'string'
      ? [...body.note.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()].slice(0, NOTE_MAX).join('') || null
      : null;
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
  const outcome = await store.report({
    slug,
    kind,
    note,
    lang: body.lang === 'ar' ? 'ar' : 'en',
    source: body.source === 'web' ? 'web' : 'app',
    ipHash: ip === 'unknown' ? null : ipHash(ip, config.tokenSecret),
  });
  if (outcome === 'rate_limited') return json(429, { error: 'rate_limited' }, { 'Retry-After': '3600' });
  return json(200, { ok: true });
}

// GET /api/report?after=<id>   (Authorization: Bearer <REPORTS_SHEET_KEY>)
// The owner's Google Sheet of reports (docs/reports-sheet.gs) asks for the ones it doesn't have yet, oldest first.
// Off until the key is set, and a short key counts as none.

const SHEET_KEY_MIN = 32;
const SHEET_ROWS = 500;

export async function handleReportsSheet(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'GET') return json(405, { error: 'method_not_allowed' }, { Allow: 'GET, POST' });
  const { config, store } = deps;
  if (!config.reportsSheetKey || config.reportsSheetKey.length < SHEET_KEY_MIN) return json(404, { error: 'not_set_up' });
  if (!sameSecret(req.headers.get('authorization') ?? '', `Bearer ${config.reportsSheetKey}`)) return json(401, { error: 'unauthorized' });
  const after = Number(new URL(req.url).searchParams.get('after') ?? 0);
  if (!Number.isSafeInteger(after) || after < 0) return json(400, { error: 'invalid_after' });
  const bySlug = new Map(deps.words.map((w) => [w.slug, w]));
  const reports = (await store.reportsAfter(after, SHEET_ROWS)).map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    word: bySlug.get(r.slug)?.ar ?? r.slug,
    url: `${config.siteUrl}/word/${r.slug}`,
    kind: KIND[r.kind] ?? r.kind,
    note: r.note,
    lang: r.lang,
    source: r.source,
  }));
  return json(200, { reports, more: reports.length === SHEET_ROWS });
}

/**
 * The owner's email of new reports: once a morning (the daily job runs every 10 minutes from 07:00), and only
 * when there are some. Never throws: it must not stop the Pearl.
 */
export async function sendReports(deps: Deps): Promise<number | string> {
  const { config, store } = deps;
  try {
    // Every morning, whatever else happens: this also forgets address hashes older than an hour and reports
    // older than a year (supabase/migrations/20261223000000_card_reports.sql).
    const reports = await store.reportsUnsent(200);
    if (!config.alertTo) return 'no_recipient';
    if (config.emailMode === 'dry-run') return 'dry_run_mode';
    if (!reports.length) return 0;
    const today = amsterdamDate(deps.now());
    const last = (await store.opsStatus()).reports_email;
    if (last?.last_ok && last.detail?.date === today) return 'already_sent';
    const r = renderReports({ reports, words: deps.words, siteUrl: config.siteUrl });
    await deps.mailer.send({ to: config.alertTo, from: config.from, ...r });
    await store.reportsMarkSent(reports.map((x) => x.id));
    await store.opsReport('reports_email', true, { date: today, reports: reports.length });
    return reports.length;
  } catch (e) {
    await reportError(deps, 'daily:reports-email', e);
    return 'failed';
  }
}

// ---------------------------------------------------------------------------------------------
// POST /api/confirm  { token }

export async function handleConfirm(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  const { token } = await readBody(req);
  if (!token || typeof token !== 'string' || token.length > 200) return json(400, { status: 'invalid' });
  const status = await deps.store.confirm(sha256(token));
  return json(status === 'confirmed' || status === 'already_confirmed' ? 200 : 400, { status });
}

// ---------------------------------------------------------------------------------------------
// POST /api/unsubscribe?token=…            one-click (RFC 8058) or from the unsubscribe page
// POST /api/unsubscribe  { token, action: "resubscribe" }

export async function handleUnsubscribe(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST' });
  const url = new URL(req.url);
  const body = await readBody(req);
  const token = url.searchParams.get('token') ?? body.token ?? '';
  const id = verifyUnsubscribeToken(token, deps.config.tokenSecret);
  if (!id) return json(400, { status: 'invalid' });
  if (body.action === 'resubscribe') return json(200, { status: await deps.store.resubscribe(id) });
  const status = await deps.store.unsubscribe(id);
  return json(200, { status: status === 'unknown' ? 'unsubscribed' : status });
}

// ---------------------------------------------------------------------------------------------
// GET /api/cron/daily   (Authorization: Bearer $CRON_SECRET)
//   ?dry=1   count recipients and render, send nothing
//   ?test=1  send today's email to the sandbox address(es) only, outside the log
//   ?force=1 ignore the 07:00 window

const BATCH = 10;
const TIME_BUDGET_MS = 45_000;

export async function handleDaily(req: Request, deps: Deps): Promise<Response> {
  const { config, store, mailer } = deps;
  if (!config.cronSecret || req.headers.get('authorization') !== `Bearer ${config.cronSecret}`) {
    return json(401, { error: 'unauthorized' });
  }
  const url = new URL(req.url);
  const flag = (k: string) => url.searchParams.get(k) === '1';
  const now = deps.now();
  const started = Date.now();

  // The scheduler calls every 10 minutes around the window; only the Amsterdam 07:xx calls send.
  if (!flag('force') && !flag('test') && !flag('dry') && amsterdamHour(now) !== config.sendHour) {
    return json(200, { skipped: 'outside_send_window', amsterdamHour: amsterdamHour(now) });
  }

  // The morning's new reports on cards go to the owner first (a test run or a dry run leaves them be).
  const reports = flag('test') || flag('dry') ? 'skipped' : await sendReports(deps);

  const date = amsterdamDate(now);
  const slug = pearlForDate(date, deps.words);
  const word = deps.words.find((w) => w.slug === slug)!;
  const only = config.emailMode === 'live' ? null : config.sandboxTo;

  const housekeeping = await store.housekeeping();
  let suppressed = 0;
  if (mailer.listSuppressed && config.emailMode !== 'dry-run') {
    try {
      for (const s of await mailer.listSuppressed(new Date(now.getTime() - 3 * 86_400_000))) {
        if (await store.suppress(s.email, s.reason)) suppressed++;
      }
    } catch (e) {
      await reportError(deps, 'daily:suppression-list', e);
    }
  }

  const bySlug = new Map(deps.words.map((w) => [w.slug, w]));
  const build = (to: string, subscriberId: string, revisit?: EmailWord): EmailMessage => {
    const links = unsubscribeLinks(config, subscriberId);
    const r = renderDaily({
      word,
      revisit,
      date,
      siteUrl: config.siteUrl,
      unsubscribeUrl: links.page,
      contactEmail: config.contactEmail,
      subjectStyle: config.subjectStyle,
    });
    return { to, from: config.from, replyTo: config.replyTo, ...r, headers: listUnsubscribeHeaders(links.oneClick) };
  };

  if (flag('test')) {
    // A preview for the owner: not logged, so it never blocks the real send.
    const sent: string[] = [];
    for (const to of config.sandboxTo) {
      await mailer.send(build(to, '00000000-0000-4000-8000-000000000000'));
      sent.push(to);
    }
    return json(200, { date, slug, test: true, sent });
  }

  if (flag('dry') || config.emailMode === 'dry-run') {
    const recipients = await store.pendingCount(date, only);
    const preview = build('reader@example.com', '00000000-0000-4000-8000-000000000000');
    return json(200, { date, slug, dryRun: true, mode: config.emailMode, recipients, subject: preview.subject, housekeeping, suppressed });
  }

  const gap = 1000 / config.ratePerSecond;
  let claimed = 0;
  let sent = 0;
  let failed = 0;
  let remaining = 0;
  const run = { date, slug, mode: config.emailMode };
  try {
    while (Date.now() - started < TIME_BUDGET_MS) {
      const batch = await store.claim(date, slug, BATCH, only);
      if (!batch.length) break;
      claimed += batch.length;
      // “A pearl to revisit”: only for subscribers with an account and a due word. If this lookup
      // fails, the email simply goes out without the line.
      let revisits = new Map<string, RevisitCandidate[]>();
      try {
        revisits = await store.revisits(
          batch.map((r) => r.subscriberId),
          now,
        );
      } catch (e) {
        await reportError(deps, 'daily:revisits', e);
      }
      for (const r of batch) {
        const t0 = Date.now();
        try {
          const pick = pickRevisit(revisits.get(r.subscriberId) ?? [], (s) => s !== slug && bySlug.has(s), now.getTime());
          const { messageId } = await mailer.send(build(r.email, r.subscriberId, pick ? bySlug.get(pick.slug) : undefined));
          await store.mark(r.subscriberId, date, 'sent', messageId);
          sent++;
        } catch (e) {
          failed++;
          await reportError(deps, 'daily:send', e);
          await store.mark(r.subscriberId, date, 'failed');
        }
        const wait = gap - (Date.now() - t0);
        if (wait > 0) await deps.sleep(wait);
      }
    }
    remaining = await store.pendingCount(date, only);
  } catch (e) {
    // Leave a trace for the health check, then let the route report the 500.
    const error = e instanceof Error ? e.message : String(e);
    await store.recordRun({ ...run, claimed, sent, failed, remaining: null, error }).catch(() => {});
    throw e;
  }
  // A missing run log must never stop the email itself; the health check notices the gap.
  const status = await store.recordRun({ ...run, claimed, sent, failed, remaining }).catch((e) => {
    void reportError(deps, 'daily:run-summary', e);
    return 'unrecorded';
  });
  return json(200, { date, slug, mode: config.emailMode, sent, failed, remaining, status, housekeeping, suppressed, reports });
}

// ---------------------------------------------------------------------------------------------
// GET /api/cron/health   (Authorization: Bearer $CRON_SECRET)
// Called by pg_cron after the send window; only the 08:xx Amsterdam call checks. If today's run is
// missing or had problems, it emails the owner (ALERT_EMAIL, else the first EMAIL_SANDBOX_TO).
//   ?dry=1   report only, never email
//   ?force=1 ignore the 08:00 window

/** Plain-language problems with a day's run; empty when all is well. */
export function runProblems(h: DayHealth): string[] {
  const problems: string[] = [];
  const { run, sends } = h;
  if (!run) {
    problems.push('No run was recorded today: the scheduler may not have called /api/cron/daily, or every call failed before it finished.');
  } else {
    if (run.status === 'error') problems.push(`The last daily call stopped with an error: ${run.last_error ?? 'unknown'}`);
    if (run.remaining && run.remaining > 0) problems.push(`${run.remaining} confirmed subscriber(s) did not get today's email.`);
  }
  if (sends.failed > 0) problems.push(`${sends.failed} send(s) failed.`);
  if (sends.reserved > 0) problems.push(`${sends.reserved} send(s) were started but never finished.`);
  return problems;
}

export async function handleHealth(req: Request, deps: Deps): Promise<Response> {
  const { config } = deps;
  if (!config.cronSecret || req.headers.get('authorization') !== `Bearer ${config.cronSecret}`) {
    return json(401, { error: 'unauthorized' });
  }
  const url = new URL(req.url);
  const flag = (k: string) => url.searchParams.get(k) === '1';
  const now = deps.now();
  if (!flag('force') && !flag('dry') && amsterdamHour(now) !== config.healthHour) {
    return json(200, { skipped: 'outside_check_window', amsterdamHour: amsterdamHour(now) });
  }
  const date = amsterdamDate(now);
  if (config.emailMode === 'dry-run') return json(200, { date, skipped: 'dry_run_mode' });

  let details: unknown;
  let problems: string[];
  try {
    const h = await deps.store.health(date);
    details = h;
    problems = runProblems(h);
  } catch (e) {
    details = null;
    problems = [`The health check could not read the run log: ${e instanceof Error ? e.message : String(e)}`];
  }

  const ok = problems.length === 0;
  let alerted = false;
  if (!ok && !flag('dry') && config.alertTo) {
    try {
      const r = renderAlert({ date, problems, details, siteUrl: config.siteUrl });
      await deps.mailer.send({ to: config.alertTo, from: config.from, ...r });
      alerted = true;
    } catch (e) {
      await reportError(deps, 'health:alert-email', e);
    }
  }
  return json(200, { date, ok, problems, alerted, details });
}

// ---------------------------------------------------------------------------------------------
// GET|HEAD /api/health   public, for the external uptime monitor
// 200 {"ok":true} when the database answers and the email settings are present; otherwise 503
// {"ok":false}. Sends nothing and says nothing more in public: what failed goes to the error log.

/** Names of missing email settings (never their values). */
export function missingEmailSettings(config: Config): string[] {
  const missing: string[] = [];
  if (!config.cronSecret) missing.push('CRON_SECRET');
  if (/@example\.com>?$/.test(config.from)) missing.push('EMAIL_FROM');
  if (config.emailMode !== 'dry-run' && (!config.ses.accessKeyId || !config.ses.secretAccessKey)) missing.push('SES keys');
  return missing;
}

const PING_TIMEOUT_MS = 5000;

export async function handlePublicHealth(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, { error: 'method_not_allowed' }, { Allow: 'GET, HEAD' });
  let dbOk = false;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`database did not answer within ${PING_TIMEOUT_MS} ms`)), PING_TIMEOUT_MS);
    });
    dbOk = await Promise.race([deps.store.ping(), timeout]).finally(() => clearTimeout(timer));
  } catch (e) {
    deps.log('health: database check failed', e);
  }
  const missing = missingEmailSettings(deps.config);
  const ok = dbOk && missing.length === 0;
  if (!ok) {
    const what = [!dbOk && 'database', missing.length && `missing ${missing.join(', ')}`].filter(Boolean).join('; ');
    // Only possible while the database answers; when it doesn't, the uptime monitor is the record.
    if (dbOk) await reportError(deps, 'health', new Error(what));
    else deps.log(`health: ${what}`);
  }
  const res = json(ok ? 200 : 503, { ok });
  return req.method === 'HEAD' ? new Response(null, { status: res.status, headers: res.headers }) : res;
}

// ---------------------------------------------------------------------------------------------
// GET /api/cron/weekly   (Authorization: Bearer $CRON_SECRET)
// The owner's weekly digest: aggregate numbers for last week (Monday to Sunday, Amsterdam), sent on
// Monday in the 08:xx Amsterdam hour to ALERT_EMAIL (else the first EMAIL_SANDBOX_TO). Once a week:
// a second call for the same week is skipped.
//   ?dry=1   return the numbers and subject, send nothing
//   ?force=1 ignore the Monday 08:00 window and the once-a-week guard

export const DIGEST_HOUR = 8;

/** Monday (YYYY-MM-DD) of the Amsterdam week containing `date`. */
export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((weekday + 6) % 7));
}

/** Last full week, as Amsterdam days [from, to): the Monday before this week's Monday, and this one. */
export function lastWeek(now: Date): { from: string; to: string } {
  const to = mondayOf(amsterdamDate(now));
  return { from: addDays(to, -7), to };
}

export async function handleWeekly(req: Request, deps: Deps): Promise<Response> {
  const { config, store } = deps;
  if (!config.cronSecret || req.headers.get('authorization') !== `Bearer ${config.cronSecret}`) {
    return json(401, { error: 'unauthorized' });
  }
  const url = new URL(req.url);
  const flag = (k: string) => url.searchParams.get(k) === '1';
  const now = deps.now();
  const today = amsterdamDate(now);
  if (!flag('force') && !flag('dry') && (mondayOf(today) !== today || amsterdamHour(now) !== DIGEST_HOUR)) {
    return json(200, { skipped: 'outside_digest_window', date: today, amsterdamHour: amsterdamHour(now) });
  }

  const week = lastWeek(now);
  const stats = await store.weeklyStats(week.from, week.to);
  const r = renderDigest({ stats, siteUrl: config.siteUrl, now });
  if (flag('dry')) return json(200, { week, dryRun: true, subject: r.subject, stats });

  const previous = stats.ops.weekly_digest;
  if (!flag('force') && previous?.last_ok && previous.detail?.week === week.from) {
    return json(200, { week, skipped: 'already_sent' });
  }
  if (!config.alertTo) return json(200, { week, skipped: 'no_recipient' });
  if (config.emailMode === 'dry-run') return json(200, { week, skipped: 'dry_run_mode' });

  try {
    await deps.mailer.send({ to: config.alertTo, from: config.from, ...r });
  } catch (e) {
    await reportError(deps, 'weekly:email', e);
    await store.opsReport('weekly_digest', false, { week: week.from }).catch(() => {});
    return json(502, { week, sent: false });
  }
  await store.opsReport('weekly_digest', true, { week: week.from }).catch((e) => reportError(deps, 'weekly:ops-report', e));
  return json(200, { week, sent: true });
}
