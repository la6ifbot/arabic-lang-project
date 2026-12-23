import type { Box } from '../shared/mastery.js';
/**
 * Subscription storage. All logic lives in SQL functions (supabase/migrations), called here either
 * through Supabase's REST API with the service role (production) or over a direct PostgreSQL
 * connection (tests), so both paths run exactly the same code.
 */
export type RequestOutcome = 'rate_limited' | 'send_confirmation' | 'confirmed' | 'noop';

export type RunStatus = 'complete' | 'had_failures' | 'incomplete' | 'error';

/** One daily call's numbers; the database adds them to the day's row (see daily_run_record). */
export interface RunRecord {
  date: string;
  slug: string;
  mode: string;
  claimed: number;
  sent: number;
  failed: number;
  /** Null when the call failed before it could count. */
  remaining: number | null;
  error?: string | null;
}

export interface DayHealth {
  run: {
    run_date: string;
    status: RunStatus;
    claimed: number;
    sent: number;
    failed: number;
    remaining: number | null;
    invocations: number;
    last_error: string | null;
    finished_at: string;
  } | null;
  sends: { sent: number; failed: number; reserved: number };
}

/** What a report on a card can be about (POST /api/report; supabase/migrations/20261223000000_card_reports.sql). */
export const REPORT_KINDS = ['meaning', 'sentence', 'voice', 'spelling', 'other'] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export interface CardReportInput {
  slug: string;
  kind: ReportKind;
  note: string | null;
  lang: 'en' | 'ar';
  source: 'app' | 'web';
  ipHash: string | null;
}

export interface CardReport {
  id: number;
  createdAt: string;
  slug: string;
  kind: ReportKind;
  note: string | null;
  lang: 'en' | 'ar';
  source: 'app' | 'web';
}

export interface Store {
  /** A report on a card: 'rate_limited' past 10 an hour from one address, or 500 a day from everyone. */
  report(p: CardReportInput): Promise<'ok' | 'rate_limited'>;
  /** The reports not emailed to the owner yet, oldest first; also forgets old address hashes and year-old reports. */
  reportsUnsent(limit: number): Promise<CardReport[]>;
  /** The reports after a given one, oldest first (the owner's Google Sheet). */
  reportsAfter(id: number, limit: number): Promise<CardReport[]>;
  /** Marks them emailed. */
  reportsMarkSent(ids: number[]): Promise<number>;
  request(p: { email: string; ipHash: string | null; userId: string | null; verified: boolean; tokenHash: string }): Promise<{
    outcome: RequestOutcome;
    subscriberId: string | null;
  }>;
  confirm(tokenHash: string): Promise<'confirmed' | 'already_confirmed' | 'expired' | 'invalid'>;
  unsubscribe(id: string): Promise<'unsubscribed' | 'unknown'>;
  resubscribe(id: string): Promise<'confirmed' | 'blocked' | 'unknown'>;
  claim(date: string, slug: string, limit: number, only: string[] | null): Promise<{ subscriberId: string; email: string }[]>;
  pendingCount(date: string, only: string[] | null): Promise<number>;
  mark(subscriberId: string, date: string, status: 'sent' | 'failed', messageId?: string | null): Promise<void>;
  suppress(email: string, reason: 'bounce' | 'complaint'): Promise<boolean>;
  housekeeping(): Promise<Record<string, number>>;
  recordRun(r: RunRecord): Promise<RunStatus>;
  health(date: string): Promise<DayHealth>;
  /** Due words of subscribers linked to an account (mastery), oldest due first, by subscriber id. */
  revisits(subscriberIds: string[], now: Date): Promise<Map<string, RevisitCandidate[]>>;
  /** One cheap round trip: true when the database answers. */
  ping(): Promise<boolean>;
  /** Writes one scrubbed failure to the error log (see server/errors.ts). */
  logError(source: string, code: string | null, message: string): Promise<void>;
  /** Records a background job's outcome (backup, restore_test, weekly_digest). */
  opsReport(name: string, ok: boolean, detail?: Record<string, number | string | boolean>): Promise<void>;
  opsStatus(): Promise<Record<string, OpsCheck>>;
  /** Aggregate counts for the weekly digest, for Amsterdam days [from, to). */
  weeklyStats(from: string, to: string): Promise<WeeklyStats>;
}

export interface OpsCheck {
  last_ok: boolean;
  last_run_at: string;
  last_ok_at: string | null;
  detail: Record<string, unknown>;
}

export interface WeeklyStats {
  from: string;
  to: string;
  subscribers: { total: number; new: number; unsubscribed: number; pending: number };
  emails: { sent: number; failed: number; bounces: number; complaints: number; days_complete: number; days_with_problems: number };
  accounts: { total: number; new: number };
  reviews: { words: number; people: number };
  /** Null until The Deep is live. */
  deep: { participants: number; [k: string]: number } | null;
  errors: { total: number; by_source: Record<string, number> };
  ops: Record<string, OpsCheck>;
}

const numbers = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, Number(v ?? 0)])) as T;

export interface RevisitCandidate {
  slug: string;
  box: Box;
  dueAt: string;
}

type Call = (fn: string, args: Record<string, unknown>, returnsSet: boolean) => Promise<unknown>;

const asReports = (rows: unknown): CardReport[] =>
  ((rows ?? []) as Record<string, unknown>[]).map((r) => ({
    id: Number(r.id),
    createdAt: new Date(r.created_at as string).toISOString(),
    slug: String(r.word_slug),
    kind: r.kind as ReportKind,
    note: typeof r.note === 'string' ? r.note : null,
    lang: r.ui_lang === 'ar' ? 'ar' : 'en',
    source: r.source === 'web' ? 'web' : 'app',
  }));

function storeFrom(call: Call): Store {
  return {
    report: async (p) =>
      (await call(
        'card_report',
        { p_slug: p.slug, p_kind: p.kind, p_note: p.note, p_lang: p.lang, p_source: p.source, p_ip_hash: p.ipHash },
        false,
      )) as 'ok' | 'rate_limited',
    reportsUnsent: async (limit) => asReports(await call('card_reports_unsent', { p_limit: limit }, true)),
    reportsAfter: async (id, limit) => asReports(await call('card_reports_after', { p_after: id, p_limit: limit }, true)),
    reportsMarkSent: async (ids) => Number((await call('card_reports_mark_sent', { p_ids: ids }, false)) ?? 0),
    async request(p) {
      const rows = (await call(
        'subscription_request',
        { p_email: p.email, p_ip_hash: p.ipHash, p_user_id: p.userId, p_verified: p.verified, p_token_hash: p.tokenHash },
        true,
      )) as { outcome: RequestOutcome; subscriber_id: string | null }[];
      return { outcome: rows[0].outcome, subscriberId: rows[0].subscriber_id };
    },
    confirm: async (h) => (await call('subscription_confirm', { p_token_hash: h }, false)) as Awaited<ReturnType<Store['confirm']>>,
    unsubscribe: async (id) => (await call('subscription_unsubscribe', { p_id: id }, false)) as Awaited<ReturnType<Store['unsubscribe']>>,
    resubscribe: async (id) => (await call('subscription_resubscribe', { p_id: id }, false)) as Awaited<ReturnType<Store['resubscribe']>>,
    async claim(date, slug, limit, only) {
      const rows = (await call('daily_claim', { p_date: date, p_slug: slug, p_limit: limit, p_only: only }, true)) as {
        subscriber_id: string;
        email: string;
      }[];
      return rows.map((r) => ({ subscriberId: r.subscriber_id, email: r.email }));
    },
    pendingCount: async (date, only) => Number(await call('daily_pending_count', { p_date: date, p_only: only }, false)),
    async mark(subscriberId, date, status, messageId = null) {
      await call('daily_mark', { p_subscriber_id: subscriberId, p_date: date, p_status: status, p_message_id: messageId }, false);
    },
    suppress: async (email, reason) => Boolean(await call('subscription_suppress', { p_email: email, p_reason: reason }, false)),
    housekeeping: async () => (await call('subscriptions_housekeeping', {}, false)) as Record<string, number>,
    recordRun: async (r) =>
      (await call(
        'daily_run_record',
        {
          p_date: r.date,
          p_slug: r.slug,
          p_mode: r.mode,
          p_claimed: r.claimed,
          p_sent: r.sent,
          p_failed: r.failed,
          p_remaining: r.remaining,
          p_error: r.error ?? null,
        },
        false,
      )) as RunStatus,
    async revisits(ids, now) {
      const out = new Map<string, RevisitCandidate[]>();
      if (!ids.length) return out;
      const rows = (await call('revisit_candidates', { p_subscriber_ids: ids, p_now: now.toISOString() }, true)) as {
        subscriber_id: string;
        word_slug: string;
        box: number;
        due_at: string | Date;
      }[];
      for (const r of rows) {
        const list = out.get(r.subscriber_id) ?? [];
        list.push({ slug: r.word_slug, box: Number(r.box) as Box, dueAt: new Date(r.due_at).toISOString() });
        out.set(r.subscriber_id, list);
      }
      return out;
    },
    ping: async () => (await call('health_ping', {}, false)) === true,
    async logError(source, code, message) {
      await call('error_log_record', { p_source: source, p_code: code, p_message: message }, false);
    },
    async opsReport(name, ok, detail = {}) {
      await call('ops_report', { p_name: name, p_ok: ok, p_detail: detail }, false);
    },
    opsStatus: async () => ((await call('ops_status', {}, false)) ?? {}) as Record<string, OpsCheck>,
    async weeklyStats(from, to) {
      const w = (await call('weekly_digest_stats', { p_from: from, p_to: to }, false)) as WeeklyStats;
      return {
        from: String(w.from).slice(0, 10),
        to: String(w.to).slice(0, 10),
        subscribers: numbers(w.subscribers),
        emails: numbers(w.emails),
        accounts: numbers(w.accounts),
        reviews: numbers(w.reviews),
        deep: w.deep ? numbers(w.deep) : null,
        errors: { total: Number(w.errors?.total ?? 0), by_source: numbers(w.errors?.by_source ?? {}) },
        ops: w.ops ?? {},
      };
    },
    async health(date) {
      const h = (await call('daily_health', { p_date: date }, false)) as DayHealth;
      const n = (v: unknown) => Number(v ?? 0);
      return { run: h.run, sends: { sent: n(h.sends.sent), failed: n(h.sends.failed), reserved: n(h.sends.reserved) } };
    },
  };
}

/** Production: Supabase REST (PostgREST) with the service-role key. */
export function restStore(supabaseUrl: string, serviceKey: string, fetchImpl: typeof fetch = fetch): Store {
  return storeFrom(async (fn, args) => {
    const res = await fetchImpl(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Supabase ${fn} failed: ${res.status} ${await res.text()}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  });
}

interface PgLike {
  query(sql: string, params: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

/** Tests and scripts: a direct PostgreSQL connection (e.g. `pg.Client`). */
export function pgStore(client: PgLike): Store {
  return storeFrom(async (fn, args, returnsSet) => {
    const names = Object.keys(args);
    const params = names.map((n) => args[n]);
    const call = `public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')})`;
    if (returnsSet) return (await client.query(`select * from ${call}`, params)).rows;
    return (await client.query(`select ${call} as v`, params)).rows[0]?.v ?? null;
  });
}
