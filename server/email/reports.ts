import type { CardReport, ReportKind } from '../store.js';
import type { EmailWord, Rendered } from './templates.js';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The kinds in plain words, for the owner's email and Google Sheet. */
export const KIND: Record<ReportKind, string> = {
  meaning: 'The meaning',
  sentence: 'The sentence or its translation',
  voice: 'The voice',
  spelling: 'The spelling or vowel marks',
  other: 'Something else',
};

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(
    new Date(iso),
  );

/**
 * The owner's morning email of new reports on cards (the 07:00 daily job). Plain on purpose: it's for one
 * person. A note is what someone typed, so it is escaped and shown as quoted text, never as a link.
 */
export function renderReports(opts: { reports: CardReport[]; words: EmailWord[]; siteUrl: string }): Rendered {
  const n = opts.reports.length;
  const subject = `Durar: ${n} new report${n === 1 ? '' : 's'} on cards`;
  const bySlug = new Map(opts.words.map((w) => [w.slug, w]));
  const items = opts.reports.map((r) => {
    const w = bySlug.get(r.slug);
    return {
      word: w ? `${w.ar} (${r.slug})` : r.slug,
      url: `${opts.siteUrl}/word/${r.slug}`,
      kind: KIND[r.kind] ?? r.kind,
      note: r.note,
      meta: `${when(r.createdAt)} · ${r.source === 'app' ? 'iPhone app' : 'website'}, ${r.lang === 'ar' ? 'in Arabic' : 'in English'}`,
    };
  });

  const text = [
    `${n} new report${n === 1 ? '' : 's'} on cards since the last email:`,
    '',
    ...items.flatMap((i) => [`• ${i.word}: ${i.kind}`, ...(i.note ? [`  “${i.note}”`] : []), `  ${i.meta}`, `  ${i.url}`, '']),
    'Reports are anonymous. Each one is emailed once; they are kept a year (supabase card_reports).',
  ].join('\n');

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.5;color:#111;background:#fff;">
<p>${n} new report${n === 1 ? '' : 's'} on cards since the last email:</p>
<ul style="padding-left:18px;">
${items
  .map(
    (i) => `<li style="margin:0 0 14px;"><a href="${esc(i.url)}" style="color:#0b5c66;"><span dir="auto">${esc(i.word)}</span></a>: <strong>${esc(i.kind)}</strong>${
      i.note ? `<br><span dir="auto" style="white-space:pre-wrap;">“${esc(i.note)}”</span>` : ''
    }<br><span style="color:#666;font-size:13px;">${esc(i.meta)}</span></li>`,
  )
  .join('\n')}
</ul>
<p style="color:#666;font-size:13px;">Reports are anonymous. Each one is emailed once; they are kept a year.</p>
</body></html>`;
  return { subject, html, text };
}
