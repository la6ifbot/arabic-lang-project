import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './lib/fonts';
import './styles.css';
import { App } from './App';
import { startHaptics } from './lib/haptics';
import { isNativeApp, lockAppZoom, markApp } from './lib/nativeApp';
import { startAppLinks } from './lib/appLinks';
import { navigate, slugFromLocation, topicFromPath } from './lib/router';
import { initialOrder, topicOrder, useDurar } from './state/store';
import { rememberedTopic } from './state/topic';

if (isNativeApp()) {
  lockAppZoom();
  markApp();
  startHaptics(useDurar, true);
}

// /sea/<topic> opens that topic; a plain visit to / opens the remembered one (today's pearl still
// comes first); a shared /word/<slug> link always opens the whole sea on that word.
const path = window.location.pathname.replace(/\/+$/, '') || '/';
const slug = slugFromLocation();
const linked = topicFromPath(path);
const topic = slug ? null : (linked ?? (path === '/' || path === '/index.html' ? rememberedTopic() : null));
useDurar.setState({ topic, order: linked ? topicOrder(linked) : initialOrder(slug, topic) });

// In the app, a durar://word/<slug> link (the widget's tap) brings its word up over that order.
if (isNativeApp()) startAppLinks(navigate);
// …and its daily reminder (src/lib/dailyReminder.ts), loaded apart so first paint doesn't grow.
if (isNativeApp()) void import('./lib/dailyReminder').then((m) => m.startReminders(navigate));
// …and when to ask for a rating (src/lib/reviewPrompt.ts).
if (isNativeApp())
  void import('./lib/reviewPrompt').then((m) =>
    m.startReviewPrompt((then) => useDurar.subscribe((s, prev) => s.known && s.known !== prev.known && then())),
  );

// The prerendered SEO copy of a word page is replaced by the live, accessible mirror.
document.getElementById('seo-word')?.remove();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
