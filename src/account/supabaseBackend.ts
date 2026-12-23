import {
  createClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthWeakPasswordError,
  type AuthChangeEvent,
  type User,
} from '@supabase/supabase-js';
import { asProgress, type Progress } from '../../shared/mastery';
import { AccountError, type AccountErrorCode, type AccountUser, type Backend, type BoardRow, type DeepMe, type EmailLinkResult, type MyData, type SubscriptionStatus } from './types';
import { SESSION_STORAGE_KEY } from './storageKeys';
import { isEmailLink, readAuthUrl, urlNotice } from './urlState';

const toUser = (u: User): AccountUser => ({
  id: u.id,
  email: u.email ?? null,
  provider: (u.app_metadata?.provider as string | undefined) ?? 'email',
  // Absent until a topic is first chosen while signed in; null is "the whole sea".
  ...(u.user_metadata && 'sea_topic' in u.user_metadata
    ? { topic: typeof u.user_metadata.sea_topic === 'string' ? u.user_metadata.sea_topic : null }
    : {}),
});

const AUTH_CODES: Partial<Record<string, AccountErrorCode>> = {
  invalid_credentials: 'invalid_credentials',
  email_not_confirmed: 'email_not_confirmed',
  user_already_exists: 'email_taken',
  email_exists: 'email_taken',
  weak_password: 'weak_password',
  same_password: 'same_password',
  over_request_rate_limit: 'rate_limited',
  // One email a minute to an address, and a limit an hour for the whole site.
  over_email_send_rate_limit: 'email_rate_limited',
  // Until custom SMTP is set up, Supabase's built-in mailer refuses addresses outside the team.
  email_address_not_authorized: 'email_unavailable',
  email_address_invalid: 'invalid_email',
  // Supabase's CAPTCHA protection refused the Turnstile token (missing, spent or failed).
  captcha_failed: 'captcha_failed',
};

function authError(error: unknown): AccountError {
  if (isAuthRetryableFetchError(error)) return new AccountError('network', error.message);
  if (isAuthWeakPasswordError(error)) return new AccountError('weak_password', error.message);
  if (isAuthApiError(error)) {
    const code = (error.code && AUTH_CODES[error.code]) || (error.status === 429 ? 'rate_limited' : undefined);
    if (code) return new AccountError(code, error.message);
    if (/invalid login credentials/i.test(error.message)) return new AccountError('invalid_credentials', error.message);
    if (/email not confirmed/i.test(error.message)) return new AccountError('email_not_confirmed', error.message);
    if (/error sending .*email/i.test(error.message)) return new AccountError('email_unavailable', error.message);
  }
  if (error instanceof Error && /fetch|network/i.test(error.message)) return new AccountError('network', error.message);
  return new AccountError('unknown', error instanceof Error ? error.message : String(error));
}

const NAME_CODES: Record<string, AccountErrorCode> = {
  length: 'name_length',
  characters: 'name_characters',
  mixed: 'name_mixed',
  reserved: 'name_reserved',
  not_allowed: 'name_not_allowed',
  taken: 'name_taken',
};

function dataError(error: { code?: string; message: string }): AccountError {
  if (error.code === 'P0001' && /pearl limit/.test(error.message)) return new AccountError('limit_reached', error.message);
  if (error.code === 'P0001' && /too many reviews/.test(error.message)) return new AccountError('rate_limited', error.message);
  if (error.code === 'P0001' && /deep_rename_too_soon/.test(error.message)) return new AccountError('rename_too_soon', error.message);
  const name = /^deep_name:(\w+)/.exec(error.message)?.[1];
  if (name && NAME_CODES[name]) return new AccountError(NAME_CODES[name], error.message);
  if (!error.code && /fetch|network/i.test(error.message)) return new AccountError('network', error.message);
  return new AccountError('unknown', `${error.code ?? ''} ${error.message}`.trim());
}

function toDeepMe(d: unknown): DeepMe | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, never>;
  return {
    name: o.name,
    generated: o.generated,
    joinedAt: o.joined_at,
    nextRenameAt: o.next_rename_at ?? null,
    live: o.live,
    all: o.all ?? null,
    week: o.week ?? null,
  };
}

export function createSupabaseBackend(url: string, anonKey: string): Backend {
  const urlState = readAuthUrl(); // before the client consumes ?code
  const client = createClient(url, anonKey, {
    // keepalive lets a save or removal finish even if the visitor closes the tab right after.
    global: { fetch: (input, init) => fetch(input, { ...init, keepalive: true }) },
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: SESSION_STORAGE_KEY,
    },
  });

  /** Unwraps a Supabase auth response, turning any failure into an AccountError. */
  const guard = async <R extends { error: unknown }>(p: Promise<R>): Promise<R> => {
    let res: R;
    try {
      res = await p;
    } catch (e) {
      throw authError(e);
    }
    if (res.error) throw authError(res.error);
    return res;
  };

  return {
    kind: 'supabase',

    async init() {
      // A link from our email templates: verify it here, so it works in any browser.
      let emailLink: EmailLinkResult | null = null;
      if (isEmailLink(urlState)) {
        try {
          // Let the client finish loading any stored session first, so it can't overwrite this one.
          await client.auth.initialize();
          const type = urlState.intent === 'reset' ? 'recovery' : 'email';
          const { error } = await client.auth.verifyOtp({ token_hash: urlState.tokenHash!, type });
          // A failure is an expired or used link (maybe opened first by a mail scanner), unless the
          // network failed: then the link is still good, and a reload tries again.
          emailLink = !error ? 'ok' : isAuthRetryableFetchError(error) ? 'offline' : 'failed';
        } catch {
          emailLink = 'offline';
        }
      }
      const { data } = await client.auth.getSession();
      const user = data.session ? toUser(data.session.user) : null;
      return { user, notice: urlNotice(urlState, emailLink, user) };
    },

    onChange(cb) {
      const { data } = client.auth.onAuthStateChange((event: AuthChangeEvent, session) => {
        // Defer: calling Supabase from inside this callback can deadlock its auth lock.
        setTimeout(() => {
          if (event === 'SIGNED_IN' && session) cb('signed-in', toUser(session.user));
          else if (event === 'SIGNED_OUT') cb('signed-out', null);
          else if (event === 'PASSWORD_RECOVERY' && session) cb('password-recovery', toUser(session.user));
        }, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async signUp(email, password, returnTo, captchaToken) {
      const { data } = await guard(
        client.auth.signUp({ email, password, options: { emailRedirectTo: returnTo, captchaToken: captchaToken ?? undefined } }),
      );
      // With email confirmation on, Supabase answers an existing address with an empty identity
      // list instead of an error (so addresses can't be probed silently).
      if (data.user && data.user.identities && data.user.identities.length === 0) throw new AccountError('email_taken');
      return { needsVerification: !data.session };
    },

    async signIn(email, password, captchaToken) {
      const { data } = await guard(client.auth.signInWithPassword({ email, password, options: { captchaToken: captchaToken ?? undefined } }));
      if (!data.user) throw new AccountError('unknown', 'no user returned');
      return toUser(data.user);
    },

    async signInWithGoogle(returnTo) {
      await guard(client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnTo } }));
    },

    async signOut() {
      await guard(client.auth.signOut());
    },

    async requestPasswordReset(email, returnTo, captchaToken) {
      await guard(client.auth.resetPasswordForEmail(email, { redirectTo: returnTo, captchaToken: captchaToken ?? undefined }));
    },

    async updatePassword(password) {
      await guard(client.auth.updateUser({ password }));
    },

    async setTopic(topic) {
      // Kept in the user's own auth metadata: no table, and it goes when the account goes.
      await guard(client.auth.updateUser({ data: { sea_topic: topic } }));
    },

    async resendVerification(email, returnTo, captchaToken) {
      await guard(
        client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: returnTo, captchaToken: captchaToken ?? undefined } }),
      );
    },

    async listSaved() {
      const { data, error } = await client
        .from('saved_pearls')
        .select('word_slug, created_at')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw dataError(error);
      return (data ?? []).map((r) => ({ slug: r.word_slug as string, savedAt: r.created_at as string }));
    },

    async save(slug, savedAt) {
      const row: Record<string, string> = { word_slug: slug };
      if (savedAt) row.created_at = savedAt;
      const { error } = await client.from('saved_pearls').insert(row);
      if (error && error.code !== '23505') throw dataError(error); // 23505: already saved
    },

    async unsave(slug) {
      const { error } = await client.from('saved_pearls').delete().eq('word_slug', slug);
      if (error) throw dataError(error);
    },

    async listProgress() {
      const { data, error } = await client
        .from('word_progress')
        .select('word_slug, box, due_at, last_reviewed_at, times_seen, lapses')
        .limit(5000);
      if (error) throw dataError(error);
      return (data ?? [])
        .map((r) =>
          asProgress({
            slug: r.word_slug,
            box: r.box,
            dueAt: r.due_at,
            lastReviewedAt: r.last_reviewed_at,
            timesSeen: r.times_seen,
            lapses: r.lapses,
          }),
        )
        .filter((p): p is Progress => p !== null);
    },

    async saveProgress(rows) {
      // Small batches: a keepalive request (which may outlive the tab) is limited to 64 KB.
      for (let i = 0; i < rows.length; i += 200) {
        const p_rows = rows.slice(i, i + 200).map((p) => ({
          word_slug: p.slug,
          box: p.box,
          due_at: p.dueAt,
          last_reviewed_at: p.lastReviewedAt,
          times_seen: p.timesSeen,
          lapses: p.lapses,
        }));
        const { error } = await client.rpc('save_progress', { p_rows });
        if (error) throw dataError(error);
      }
    },

    async recordReviews(reviews) {
      const out: Progress[] = [];
      for (let i = 0; i < reviews.length; i += 100) {
        const { data, error } = await client.rpc('record_reviews', { p_reviews: reviews.slice(i, i + 100) });
        if (error) throw dataError(error);
        for (const r of (data ?? []) as Record<string, unknown>[]) {
          const p = asProgress({
            slug: r.word_slug,
            box: r.box,
            dueAt: r.due_at,
            lastReviewedAt: r.last_reviewed_at,
            timesSeen: r.times_seen,
            lapses: r.lapses,
          });
          if (p) out.push(p);
        }
      }
      return out;
    },

    async deepBoards() {
      const [rows, info] = await Promise.all([
        client.from('deep_board').select('board, rank, name, score, pearls').lte('rank', 10).order('rank'),
        client.from('deep_board_info').select('board, divers, refreshed_at'),
      ]);
      if (rows.error) throw dataError(rows.error);
      if (info.error) throw dataError(info.error);
      const pick = (b: string) => ({
        rows: (rows.data ?? []).filter((r) => r.board === b).map(({ rank, name, score, pearls }) => ({ rank, name, score, pearls }) as BoardRow),
        divers: (info.data ?? []).find((r) => r.board === b)?.divers ?? 0,
      });
      return { week: pick('week'), all: pick('all'), refreshedAt: info.data?.[0]?.refreshed_at ?? null };
    },

    async deepMe() {
      const { data, error } = await client.rpc('deep_me');
      if (error) throw dataError(error);
      return toDeepMe(data);
    },

    async deepJoin(name, script) {
      const { data, error } = await client.rpc('deep_join', { p_name: name, p_script: script });
      if (error) throw dataError(error);
      return toDeepMe(data)!;
    },

    async deepRename(name, script) {
      const { data, error } = await client.rpc('deep_rename', { p_name: name, p_script: script });
      if (error) throw dataError(error);
      return toDeepMe(data)!;
    },

    async deepLeave() {
      const { error } = await client.rpc('deep_leave');
      if (error) throw dataError(error);
    },

    async resetProgress() {
      const { error } = await client.rpc('reset_my_progress');
      if (error) throw dataError(error);
    },

    async accessToken() {
      const { data } = await client.auth.getSession();
      return data.session?.access_token ?? null;
    },

    async getSubscription() {
      const { data, error } = await client.rpc('my_subscription');
      if (error) throw dataError(error);
      return (data ?? 'none') as SubscriptionStatus;
    },

    async unsubscribeMe() {
      const { error } = await client.rpc('unsubscribe_me');
      if (error) throw dataError(error);
    },

    async exportMyData() {
      const { data, error } = await client.rpc('export_my_data');
      if (error) throw dataError(error);
      return data as MyData;
    },

    async deleteAccount() {
      const { error } = await client.rpc('delete_my_account');
      if (error) throw dataError(error);
      // The user no longer exists; just drop the local session.
      await client.auth.signOut({ scope: 'local' });
    },
  };
}
