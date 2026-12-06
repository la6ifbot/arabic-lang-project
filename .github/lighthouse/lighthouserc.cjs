// Lighthouse CI for a Vercel deploy (.github/workflows/lighthouse.yml; Phase 0.9, decision 17).
// The home page and one word page, three phone runs each. The GitHub runner has no GPU, so it measures
// the text-only fallback, as PageSpeed Insights does; real phones draw the 3D sea instead.
//
// BASE_URL: the deploy to test. VERCEL_BYPASS: Vercel's "Protection Bypass for Automation" secret,
// needed for previews (they sit behind Vercel's login). Lighthouse keeps request headers in its
// reports, so the reports stay on the runner: only the summary (summary.mjs) is published.
const base = (process.env.BASE_URL || '').replace(/\/$/, '');
const headers = { 'x-vercel-skip-toolbar': '1' };
if (process.env.VERCEL_BYPASS) headers['x-vercel-protection-bypass'] = process.env.VERCEL_BYPASS;

module.exports = {
  ci: {
    collect: {
      url: [`${base}/`, `${base}/word/sarab`],
      numberOfRuns: 3,
      settings: {
        extraHeaders: JSON.stringify(headers),
        chromeFlags: '--headless=new --no-sandbox',
      },
    },
    assert: {
      // Judged on the median run. Only what a shared runner measures reliably fails the check; the
      // speed numbers themselves go in the summary.
      aggregationMethod: 'median-run',
      assertions: {
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'categories:accessibility': ['error', { minScore: 1 }],
        'categories:seo': ['error', { minScore: 0.9 }],
        'categories:performance': ['error', { minScore: 0.5 }],
        'total-byte-weight': ['error', { maxNumericValue: 1_200_000 }],
      },
    },
    upload: { target: 'filesystem', outputDir: '.lighthouseci/reports' },
  },
};
