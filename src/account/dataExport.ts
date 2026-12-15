// Download my data: a JSON file of everything Durar keeps about the signed-in user. Loaded when it's asked
// for (src/account/store.ts), not at first paint.
import { friendlyMessage } from './errors';
import { announce, useDataExport } from './store';
import type { Backend } from './types';

/** The iPhone app: the page was marked at start (markApp, src/lib/nativeApp.ts). */
const inApp = () => document.documentElement.dataset.app !== undefined;

export async function downloadMyData(backend: () => Promise<Backend>) {
  try {
    const data = await (await backend()).exportMyData();
    const exportedAt = new Date().toISOString();
    const file = { about: 'Everything Durar (durar.space) keeps about your account.', exported_at: exportedAt, ...data };
    const text = JSON.stringify(file, null, 2) + '\n';
    const name = `durar-my-data-${exportedAt.slice(0, 10)}.json`;
    if (inApp()) {
      // The app can't download: iOS's share sheet instead, whose "Save to Files" keeps it (src/lib/appFiles.ts).
      const kept = await (await import('../lib/appFiles')).shareTextFile(name, text);
      const message = kept ? 'Your data is ready as a JSON file.' : '';
      useDataExport.setState({ state: kept ? 'done' : 'idle', message });
      if (kept) announce(message);
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    const message = 'Your data has been downloaded as a JSON file.';
    useDataExport.setState({ state: 'done', message });
    announce(message);
  } catch (e) {
    const message = `We couldn’t prepare your data. ${friendlyMessage(e)}`;
    useDataExport.setState({ state: 'error', message });
    announce(message);
    // The app's account menu has closed, so say it where it can be seen.
    if (inApp()) window.alert(message);
  }
}
