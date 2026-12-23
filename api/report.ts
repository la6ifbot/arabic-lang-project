import { appPreflight, withAppCors } from '../server/cors.js';
import { route } from '../server/deps.js';
import { handleReport, handleReportsSheet } from '../server/handlers.js';

// A report on a card, from the iPhone app (src/ui/ReportButton.tsx).
export const POST = withAppCors(route(handleReport, 'report'));
// The owner's Google Sheet of reports, with its key (docs/reports-sheet.gs).
export const GET = route(handleReportsSheet, 'reports-sheet');
// The iPhone app's browser asks first (server/cors.ts).
export const OPTIONS = appPreflight;
