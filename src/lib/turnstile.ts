import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_ORIGIN } from '../../shared/site';
import { isNativeApp } from './nativeApp';

/**
 * Cloudflare Turnstile, the quiet “are you a person?” check on the subscribe, sign-up, sign-in and
 * password-reset forms. It runs in the background while the form is open (managed mode, shown only
 * when Cloudflare needs a click), and each request spends one token.
 *
 * Without VITE_TURNSTILE_SITE_KEY nothing loads and requests carry no token (local development).
 * CI and previews use Cloudflare's test keys; see docs/OPERATIONS.md.
 */

declare global {
  interface Window {
    /** Test hook: overrides the build-time site key ('' turns the check off). */
    __DURAR_TURNSTILE_SITEKEY__?: string;
    /** Test hook: where the iPhone app's check page is (normally https://durar.space/app-check). */
    __DURAR_APP_CHECK_URL__?: string;
    turnstile?: TurnstileApi;
  }
}

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}

const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export function turnstileSiteKey(): string {
  if (typeof window !== 'undefined' && typeof window.__DURAR_TURNSTILE_SITEKEY__ === 'string') return window.__DURAR_TURNSTILE_SITEKEY__;
  return import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
}

let loading: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile missing')));
    s.onerror = () => {
      loading = null; // a later form may try again
      s.remove();
      reject(new Error('turnstile blocked'));
    };
    document.head.appendChild(s);
  });
  return loading;
}

/**
 * In the iPhone app the page's address is capacitor://localhost, where Cloudflare's check can't run: it
 * needs an http(s) page on one of the site key's hostnames, and Cloudflare's advice for apps is to show
 * a page from your own domain. So the app frames https://durar.space/app-check (public/app-check/),
 * which runs the check and hands each token over with postMessage. Same shape as window.turnstile,
 * so useTurnstile works the same either way.
 */
function frameApi(url: string): TurnstileApi {
  const target = new URL(url, window.location.href);
  const frames = new Map<string, { frame: HTMLIFrameElement; off: () => void }>();
  let n = 0;
  return {
    render(el, options) {
      const o = options as { sitekey: string; callback(t: string): void; 'expired-callback'(): void; 'error-callback'(): boolean };
      const src = new URL(target);
      src.searchParams.set('sitekey', o.sitekey);
      src.searchParams.set('origin', window.location.origin);
      const frame = document.createElement('iframe');
      frame.src = src.toString();
      frame.title = 'Quick check that you’re a person';
      frame.className = 'turnstile-frame';
      const listen = (e: MessageEvent) => {
        const d = e.data as { durar?: string; type?: string; token?: string } | null;
        if (e.source !== frame.contentWindow || e.origin !== target.origin || d?.durar !== 'check') return;
        if (d.type === 'token' && d.token) o.callback(d.token);
        else if (d.type === 'expired') o['expired-callback']();
        else if (d.type === 'error') o['error-callback']();
        // Cloudflare wants a click: the frame opens for it, then closes again.
        else if (d.type === 'show' || d.type === 'hide') frame.classList.toggle('open', d.type === 'show');
      };
      window.addEventListener('message', listen);
      el.appendChild(frame);
      const id = `frame-${++n}`;
      frames.set(id, { frame, off: () => window.removeEventListener('message', listen) });
      return id;
    },
    reset(id) {
      frames.get(id)?.frame.contentWindow?.postMessage({ durar: 'check-reset' }, target.origin);
    },
    remove(id) {
      const f = frames.get(id);
      if (!f) return;
      f.off();
      f.frame.remove();
      frames.delete(id);
    },
  };
}

let framed: TurnstileApi | null = null;

/** Cloudflare's script on the website; the framed check page in the iPhone app. */
function loadApi(): Promise<TurnstileApi> {
  if (!isNativeApp()) return loadScript();
  framed ??= frameApi(window.__DURAR_APP_CHECK_URL__ ?? `${DEFAULT_ORIGIN}/app-check`);
  return Promise.resolve(framed);
}

/** Thrown when no token could be had; the form shows TURNSTILE_MESSAGE. */
export class TurnstileError extends Error {}

export const TURNSTILE_MESSAGE =
  'We couldn’t finish the quick check that keeps bots out. Check your connection, reload the page and try again.';

const WAIT_MS = 60_000; // long enough to answer a challenge Cloudflare shows

/**
 * Renders the widget into the returned ref while `active` is set (a new value renders it afresh, for
 * when the ref moves to another element), and returns `getToken()`, which resolves
 * with a fresh token (waiting for one if the check is still running) and then starts the next one.
 * Resolves with null when Turnstile is off.
 */
export function useTurnstile(active: string | boolean = true) {
  const ref = useRef<HTMLDivElement>(null);
  const api = useRef<TurnstileApi | null>(null);
  const widget = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiters = useRef<{ resolve: (t: string) => void; reject: (e: Error) => void }[]>([]);
  const failed = useRef(false);
  const [waiting, setWaiting] = useState(false);
  const siteKey = turnstileSiteKey();

  useEffect(() => {
    if (!siteKey || !active || !ref.current) return;
    let cancelled = false;
    const el = ref.current;
    const fail = () => {
      failed.current = true;
      for (const w of waiters.current.splice(0)) w.reject(new TurnstileError('turnstile failed'));
    };
    loadApi()
      .then((ts) => {
        if (cancelled) return;
        api.current = ts;
        widget.current = ts.render(el, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          size: 'flexible',
          'refresh-expired': 'auto',
          callback: (t: string) => {
            failed.current = false;
            const w = waiters.current.shift();
            if (w) {
              w.resolve(t);
              if (widget.current) ts.reset(widget.current);
            } else token.current = t;
          },
          'expired-callback': () => (token.current = null),
          'error-callback': () => {
            token.current = null;
            fail();
            return true; // handled: Turnstile retries on its own and doesn't log
          },
        });
      })
      .catch(() => !cancelled && fail());
    return () => {
      cancelled = true;
      if (widget.current && api.current) api.current.remove(widget.current);
      widget.current = null;
      token.current = null;
    };
  }, [siteKey, active]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!siteKey) return null;
    const ready = token.current;
    if (ready) {
      token.current = null;
      if (widget.current) api.current?.reset(widget.current);
      return ready;
    }
    if (failed.current && !widget.current) throw new TurnstileError('turnstile unavailable');
    if (failed.current && widget.current) {
      failed.current = false;
      api.current?.reset(widget.current);
    }
    setWaiting(true);
    try {
      return await new Promise<string>((resolve, reject) => {
        const entry = { resolve, reject };
        waiters.current.push(entry);
        setTimeout(() => {
          const i = waiters.current.indexOf(entry);
          if (i >= 0) {
            waiters.current.splice(i, 1);
            reject(new TurnstileError('turnstile timeout'));
          }
        }, WAIT_MS);
      });
    } finally {
      setWaiting(false);
    }
  }, [siteKey]);

  return { ref, getToken, waiting, enabled: !!siteKey };
}
