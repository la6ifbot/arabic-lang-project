import { DEFAULT_ORIGIN } from '../../shared/site';
import { isNativeApp } from './nativeApp';

/** A report on a card (src/ui/ReportDialog.tsx → POST /api/report, server/handlers.ts). */
export type ReportKind = 'meaning' | 'sentence' | 'voice' | 'spelling' | 'other';
export type ReportError = 'rate_limited' | 'network' | 'server';

export async function sendReport(r: { slug: string; kind: ReportKind; note: string; lang: 'en' | 'ar' }): Promise<void> {
  let res: Response;
  try {
    // The iPhone app has no /api of its own: it asks durar.space, which lets the app in (server/cors.ts).
    res = await fetch(`${isNativeApp() ? DEFAULT_ORIGIN : ''}/api/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...r, note: r.note || undefined, source: isNativeApp() ? 'app' : 'web' }),
    });
  } catch {
    throw new Error('network' satisfies ReportError);
  }
  if (res.status === 429) throw new Error('rate_limited' satisfies ReportError);
  if (!res.ok) throw new Error('server' satisfies ReportError);
}
