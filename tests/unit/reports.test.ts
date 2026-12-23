/**
 * Reports on a card (POST /api/report) and the owner's morning email of them, against a small in-memory
 * store. The SQL behind it (limits, retention) is covered in tests/unit/server.test.ts with PostgreSQL.
 */
import { describe, expect, test } from 'vitest';
import words from '../../src/data/words.json';
import { loadConfig } from '../../server/config';
import { memorySender } from '../../server/email/memory';
import { renderReports } from '../../server/email/reports';
import type { EmailWord } from '../../server/email/templates';
import { handleReport, handleReportsSheet, sendReports, type Deps } from '../../server/handlers';
import type { CardReport, CardReportInput, OpsCheck, Store } from '../../server/store';

const SITE = 'https://durar.example';
const ENV = {
  SITE_URL: SITE,
  EMAIL_MODE: 'live',
  EMAIL_SANDBOX_TO: 'owner@example.org',
  EMAIL_FROM: 'Durar <pearl@durar.example>',
  EMAIL_TOKEN_SECRET: 'x'.repeat(40),
  CRON_SECRET: 'cron-secret',
  SES_ACCESS_KEY_ID: 'AKIATEST',
  SES_SECRET_ACCESS_KEY: 'test',
};
const W = words as EmailWord[];
const SLUG = W[0].slug;

function fakeStore(limited = false) {
  const saved: (CardReportInput & { id: number; emailed: boolean })[] = [];
  const ops: Record<string, OpsCheck> = {};
  const errors: string[] = [];
  const store = {
    async report(p: CardReportInput) {
      if (limited) return 'rate_limited';
      saved.push({ ...p, id: saved.length + 1, emailed: false });
      return 'ok';
    },
    async reportsUnsent(limit: number): Promise<CardReport[]> {
      return saved
        .filter((r) => !r.emailed)
        .slice(0, limit)
        .map((r) => ({ id: r.id, createdAt: '2026-12-23T09:00:00.000Z', slug: r.slug, kind: r.kind, note: r.note, lang: r.lang, source: r.source }));
    },
    async reportsAfter(id: number, limit: number): Promise<CardReport[]> {
      return saved
        .filter((r) => r.id > id)
        .slice(0, limit)
        .map((r) => ({ id: r.id, createdAt: '2026-12-23T09:00:00.000Z', slug: r.slug, kind: r.kind, note: r.note, lang: r.lang, source: r.source }));
    },
    async reportsMarkSent(ids: number[]) {
      for (const r of saved) if (ids.includes(r.id)) r.emailed = true;
      return ids.length;
    },
    async opsReport(name: string, ok: boolean, detail: Record<string, unknown> = {}) {
      const now = new Date().toISOString();
      ops[name] = { last_ok: ok, last_run_at: now, last_ok_at: ok ? now : null, detail } as OpsCheck;
    },
    async opsStatus() {
      return ops;
    },
    async logError(source: string) {
      errors.push(source);
    },
  } as unknown as Store;
  return { store, saved, ops, errors };
}

function makeDeps(env: Record<string, string> = {}, fake = fakeStore(), now = new Date('2026-12-24T06:05:00Z')) {
  const mailer = memorySender();
  const deps: Deps = {
    config: loadConfig({ ...ENV, ...env }),
    store: fake.store,
    mailer,
    words: W,
    verifyUser: async () => null,
    verifyTurnstile: async () => true,
    now: () => now,
    sleep: async () => {},
    log: () => {},
  };
  return { deps, mailer, ...fake };
}

const post = (body: unknown, ip = '203.0.113.9') =>
  new Request(`${SITE}/api/report`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) });

describe('POST /api/report', () => {
  test('keeps a report: the card, the kind, the note, the language; the address only as a keyed hash', async () => {
    const { deps, saved } = makeDeps();
    const res = await handleReport(post({ slug: SLUG, kind: 'voice', note: '  the ج sounds like a g  ', lang: 'ar', source: 'app' }), deps);
    expect(res.status).toBe(200);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ slug: SLUG, kind: 'voice', note: 'the ج sounds like a g', lang: 'ar', source: 'app' });
    expect(saved[0].ipHash).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(saved[0].ipHash).not.toContain('203.0.113.9');
  });

  test('no note is fine; a long one is cut to 500 characters and control characters are dropped', async () => {
    const { deps, saved } = makeDeps();
    expect((await handleReport(post({ slug: SLUG, kind: 'meaning' }), deps)).status).toBe(200);
    expect(saved[0].note).toBeNull();
    await handleReport(post({ slug: SLUG, kind: 'other', note: `a\u0000b\u0007${'ب'.repeat(600)}` }), deps);
    expect(saved[1].note!.startsWith('abب')).toBe(true);
    expect([...saved[1].note!]).toHaveLength(500);
    expect(saved[1].lang).toBe('en');
  });

  test('refuses an unknown card or kind, and anything but POST', async () => {
    const { deps, saved } = makeDeps();
    expect((await handleReport(post({ slug: 'no-such-word', kind: 'voice' }), deps)).status).toBe(400);
    expect((await handleReport(post({ slug: SLUG, kind: 'everything' }), deps)).status).toBe(400);
    expect((await handleReport(new Request(`${SITE}/api/report`), deps)).status).toBe(405);
    expect(saved).toHaveLength(0);
  });

  test('the honeypot looks like success but keeps nothing', async () => {
    const { deps, saved } = makeDeps();
    expect((await handleReport(post({ slug: SLUG, kind: 'voice', website: 'spam.example' }), deps)).status).toBe(200);
    expect(saved).toHaveLength(0);
  });

  test('429 when the limit is reached', async () => {
    const { deps } = makeDeps({}, fakeStore(true));
    const res = await handleReport(post({ slug: SLUG, kind: 'voice' }), deps);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
  });
});

describe('GET /api/report, the owner’s Google Sheet', () => {
  const KEY = 'k'.repeat(64);
  const get = (auth?: string, query = '') => new Request(`${SITE}/api/report${query}`, { headers: auth ? { authorization: auth } : {} });

  test('only with the key: off until it is set (a short one counts as none), and 401 for any other', async () => {
    for (const env of [{}, { REPORTS_SHEET_KEY: '' }, { REPORTS_SHEET_KEY: 'short' }]) {
      const { deps } = makeDeps(env as Record<string, string>);
      expect((await handleReportsSheet(get('Bearer short'), deps)).status).toBe(404);
      expect((await handleReportsSheet(get(), deps)).status).toBe(404);
    }
    const { deps } = makeDeps({ REPORTS_SHEET_KEY: KEY });
    await handleReport(post({ slug: SLUG, kind: 'voice', note: 'secret' }), deps);
    for (const auth of [undefined, '', 'Bearer ', KEY, `Bearer ${KEY}x`, 'Bearer cron-secret']) {
      const res = await handleReportsSheet(get(auth), deps);
      expect(res.status).toBe(401);
      expect(await res.text()).not.toContain('secret');
    }
  });

  test('the reports after a given one, ready to read, without the address hash', async () => {
    const { deps } = makeDeps({ REPORTS_SHEET_KEY: KEY });
    await handleReport(post({ slug: SLUG, kind: 'voice' }), deps);
    await handleReport(post({ slug: SLUG, kind: 'spelling', note: 'wrong tanween', lang: 'ar' }), deps);
    const res = await handleReportsSheet(get(`Bearer ${KEY}`, '?after=1'), deps);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      reports: [{ id: 2, createdAt: '2026-12-23T09:00:00.000Z', word: W[0].ar, url: `${SITE}/word/${SLUG}`, kind: 'The spelling or vowel marks', note: 'wrong tanween', lang: 'ar', source: 'app' }],
      more: false,
    });
    for (const bad of ['x', '-1', '1.5']) expect((await handleReportsSheet(get(`Bearer ${KEY}`, `?after=${bad}`), deps)).status).toBe(400);
  });
});

describe('the morning email of reports', () => {
  test('sends the new reports to the owner once a morning, then marks them', async () => {
    const { deps, mailer, saved, ops } = makeDeps();
    await handleReport(post({ slug: SLUG, kind: 'spelling', note: 'wrong tanween' }), deps);
    await handleReport(post({ slug: W[1].slug, kind: 'voice' }), deps);
    expect(await sendReports(deps)).toBe(2);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe('owner@example.org');
    expect(mailer.sent[0].subject).toBe('Durar: 2 new reports on cards');
    expect(mailer.sent[0].text).toContain('wrong tanween');
    expect(mailer.sent[0].text).toContain(`${SITE}/word/${SLUG}`);
    expect(saved.every((r) => r.emailed)).toBe(true);
    expect(ops.reports_email.detail).toMatchObject({ date: '2026-12-24', reports: 2 });

    // The daily job runs every 10 minutes from 07:00: a new report later that morning waits for tomorrow.
    await handleReport(post({ slug: SLUG, kind: 'other' }), deps);
    expect(await sendReports(deps)).toBe('already_sent');
    expect(mailer.sent).toHaveLength(1);
  });

  test('no reports, no email; and none in dry-run mode or without a recipient', async () => {
    const quiet = makeDeps();
    expect(await sendReports(quiet.deps)).toBe(0);
    expect(quiet.mailer.sent).toHaveLength(0);

    const dry = makeDeps({ EMAIL_MODE: 'dry-run' });
    await handleReport(post({ slug: SLUG, kind: 'voice' }), dry.deps);
    expect(await sendReports(dry.deps)).toBe('dry_run_mode');
    expect(dry.saved[0].emailed).toBe(false);
  });

  test('a failure is logged, never thrown (the Pearl still goes out)', async () => {
    const fake = fakeStore();
    (fake.store as { reportsUnsent: unknown }).reportsUnsent = async () => {
      throw new Error('database down');
    };
    const { deps, errors } = makeDeps({}, fake);
    expect(await sendReports(deps)).toBe('failed');
    expect(errors).toEqual(['daily:reports-email']);
  });

  test('what people typed is escaped, never markup', () => {
    const r = renderReports({
      reports: [{ id: 1, createdAt: '2026-12-23T09:00:00.000Z', slug: SLUG, kind: 'other', note: '<img src=x onerror=alert(1)> & "hi"', lang: 'en', source: 'app' }],
      words: W,
      siteUrl: SITE,
    });
    expect(r.subject).toBe('Durar: 1 new report on cards');
    expect(r.html).not.toContain('<img');
    expect(r.html).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;hi&quot;');
    expect(r.html).toContain(W[0].ar);
    expect(r.text).toContain('iPhone app, in English');
  });
});
