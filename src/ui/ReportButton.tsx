import { lazy, Suspense, useState } from 'react';
import { useT } from '../lib/uiLang';
import './report.css';

// The window and its sending code load on the first tap.
const ReportDialog = lazy(() => import('./ReportDialog'));

/**
 * The iPhone app's small flag in the card's top-left corner, opposite the save pearl (the owner, 23 Dec 2026:
 * "a little report button for the card or a flag so they report something is not correct so we can fix it").
 * The report goes to POST /api/report; the owner gets the new ones by email each morning.
 */
export default function ReportButton({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  return (
    <>
      <button
        type="button"
        className="report-btn"
        aria-label={t('Report a mistake on this card', 'الإبلاغ عن خطأ في هذه البطاقة')}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onPointerDown={(e) => e.stopPropagation()}
        data-testid="report-button"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7.5 20.5V4M7.5 4.8h9.8l-2.3 3.9 2.3 3.9H7.5" />
        </svg>
      </button>
      {open && (
        <Suspense fallback={null}>
          <ReportDialog slug={slug} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
