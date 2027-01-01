import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { accountsMode } from './account/backend';
import { HELP_SEEN_KEY, INSTALL_HINT_KEY } from './account/storageKeys';
import { bootAccounts, toggleSave, useAccount } from './account/store';
import { hasAuthCallback } from './account/urlState';
import { configureTextureSize } from './lib/cardTexture';
import { mayHaveWebGL2, pickQuality, prefersReducedMotion } from './lib/device';
import { loadCardFonts } from './lib/fonts';
import { isFullscreen, offersFullscreen, takeInstallHint, toggleFullscreen } from './lib/fullscreen';
import { cancelIdle, whenIdle } from './lib/idle';
import { isNativeApp } from './lib/nativeApp';
import { loadedVoice, useVoiceModule, withVoice } from './lib/voiceLoader';
import { WORD_BY_SLUG } from './lib/words';
import { linkHandler, syncUrl, useRoute } from './lib/router';
import { cornerAnchor, crispText, reportAnchor, saveAnchor } from './state/anchors';
import { loadAnatomy, openAnatomy, openWords, useDialogs } from './state/dialogs';
import { startProgress } from './state/progress';
import { useDurar } from './state/store';
import { loadTour, useTour } from './state/tour';
import { introduceLandingTopic } from './state/topicIntro';
import { AccountMenu } from './ui/AccountMenu';
import { CardActions } from './ui/CardActions';
import { SaveButton } from './ui/SaveButton';
import { FullscreenButton } from './ui/FullscreenButton';
import { HelpBox } from './ui/HelpBox';
import { LangButton } from './ui/LangButton';
import { WordTapHint } from './ui/WordTapHint';
import { Announcer } from './ui/Announcer';
import { PearlLabel } from './ui/PearlLabel';
import { ProgressNote } from './ui/ProgressNote';
import { SearchBar } from './ui/SearchBar';
import { StatusAnnouncer } from './ui/StatusAnnouncer';
import { SwipeControls } from './ui/SwipeControls';
import { DragLabel } from './ui/DragLabel';
import { TextView } from './ui/TextView';
import { TopicPicker } from './ui/TopicPicker';
import { useCardZone } from './ui/useCardZone';

// three.js + r3f load in their own chunk so the chrome, text and SEO copy paint immediately.
const Experience = lazy(() => import('./scene/Experience').then((m) => ({ default: m.Experience })));
// Pages and dialogs that most visits never open are their own small chunks too.
const LibraryPage = lazy(() => import('./pages/LibraryPage'));
// The iPhone app's My Pearls is only the saved pearls (the owner, 9 Dec 2026).
const SavedPearlsPage = lazy(() => import('./pages/SavedPearlsPage'));
const DeepPage = lazy(() => import('./pages/DeepPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const CreditsPage = lazy(() => import('./pages/CreditsPage'));
const SupportPage = lazy(() => import('./pages/SupportPage'));
const EmailLinkPage = lazy(() => import('./pages/EmailLinkPage'));
// The app's report flag (and its window) loads after the first paint.
const ReportButton = lazy(() => import('./ui/ReportButton'));
// The app's daily pearls, journey and milestones (src/journey/).
const Journey = lazy(() => import('./journey/Journey'));
const SwipeNudge = lazy(() => import('./ui/SwipeNudge'));
const SubscribeModal = lazy(() => import('./ui/SubscribeModal'));
const AuthModal = lazy(() => import('./ui/AuthModal'));
const DeleteAccountDialog = lazy(() => import('./ui/DeleteAccountDialog'));
const ResetProgressDialog = lazy(() => import('./ui/ResetProgressDialog'));
const AboutModal = lazy(() => import('./ui/AboutModal'));
const Anatomy = lazy(loadAnatomy);
const InstallHint = lazy(() => import('./ui/InstallHint'));
const Tour = lazy(loadTour);
const WordsDialog = lazy(() => import('./ui/WordsDialog'));
const TopicIntroModal = lazy(() => import('./ui/TopicIntroModal'));
// How to say and write the focused word, for screen readers and search engines (src/ui/WordFacts.tsx).
const WordFacts = lazy(() => import('./ui/WordFacts'));

// Read before “How it works” marks itself seen on a first visit.
const helpSeenAtStart = (() => {
  try {
    return localStorage.getItem(HELP_SEEN_KEY) !== null;
  } catch {
    return false;
  }
})();

class SceneBoundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('Durar: 3D scene unavailable, using the text-only view.', error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const NO_WEBGL = 'Your browser can’t show the 3D sea right now, so here is the quiet, text-only version.';

/** The iPhone app (read once at start, like src/scene/Runtime.tsx). */
const APP = isNativeApp();

export function App() {
  const route = useRoute((s) => s.route);
  const authOpen = useAccount((s) => s.auth !== null);
  const confirmDelete = useAccount((s) => s.confirmDelete);
  const subscribeOpen = useDialogs((s) => s.subscribe);
  const resetOpen = useDialogs((s) => s.resetProgress);
  const aboutOpen = useDialogs((s) => s.about);
  const anatomyOpen = useDialogs((s) => s.anatomy !== null);
  const tourOpen = useTour((s) => s.open);
  const wordsOpen = useDialogs((s) => s.words !== null);
  const topicIntro = useDialogs((s) => s.topicIntro);

  // Auth redirects (email links, Google) must be handled right away, wherever they land.
  useEffect(() => {
    if (hasAuthCallback() || route.name === 'library' || route.name === 'deep' || route.name === 'privacy' || route.name === 'credits' || route.name === 'support') void bootAccounts();
  }, [route.name]);

  useEffect(() => {
    if (route.name === 'library') document.title = 'My Pearls · Durar';
    else if (route.name === 'deep') document.title = 'The Deep · Durar';
    else if (route.name === 'privacy') document.title = 'Privacy · Durar';
    else if (route.name === 'credits') document.title = 'Credits · Durar';
    else if (route.name === 'support') document.title = 'Help & support · Durar';
  }, [route.name]);

  return (
    <>
      {route.name === 'scene' ? (
        <Sea />
      ) : (
        <Suspense fallback={<div className="page-loading" aria-hidden="true" />}>
          {route.name === 'library' ? (
            isNativeApp() ? (
              <SavedPearlsPage />
            ) : (
              <LibraryPage />
            )
          ) : route.name === 'deep' ? (
            <DeepPage />
          ) : route.name === 'privacy' ? (
            <PrivacyPage />
          ) : route.name === 'credits' ? (
            <CreditsPage />
          ) : route.name === 'support' ? (
            <SupportPage />
          ) : (
            <EmailLinkPage kind={route.name} />
          )}
        </Suspense>
      )}
      <StatusAnnouncer />
      <Suspense fallback={null}>
        {authOpen && <AuthModal />}
        {confirmDelete && <DeleteAccountDialog />}
        {subscribeOpen && <SubscribeModal />}
        {resetOpen && <ResetProgressDialog />}
        {aboutOpen && <AboutModal />}
        {anatomyOpen && route.name === 'scene' && <Anatomy />}
        {tourOpen && route.name === 'scene' && <Tour />}
        {wordsOpen && route.name === 'scene' && <WordsDialog />}
        {topicIntro && route.name === 'scene' && <TopicIntroModal topic={topicIntro} />}
      </Suspense>
    </>
  );
}

/** The main, full-screen sea of pearls. */
function Sea() {
  const webgl = useMemo(mayHaveWebGL2, []);
  const reducedMotion = useMemo(prefersReducedMotion, []);
  const quality = useMemo(pickQuality, []);
  const [fontsReady, setFontsReady] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [lost, setLost] = useState(false);
  const [touched, setTouched] = useState(false);
  const [installHint, setInstallHint] = useState(false);
  const textMode = useDurar((s) => s.textMode);
  const setTextMode = useDurar((s) => s.setTextMode);
  const focused = useDurar((s) => s.order[0]);

  useEffect(() => {
    configureTextureSize(window.innerHeight * 0.74, quality.maxDpr);
    loadCardFonts().then(() => setFontsReady(true));
  }, [quality]);

  const topic = useDurar((s) => s.topic);
  useEffect(() => syncUrl(focused, topic), [focused, topic]);

  // Voice: a new card stops the last one's audio, and its own loads while the browser is idle.
  const voice = useVoiceModule();
  useEffect(() => {
    loadedVoice()?.stop();
    let live = true;
    const id = whenIdle(() => withVoice((m) => live && m.prefetchWord(focused)));
    return () => {
      live = false;
      cancelIdle(id);
    };
  }, [focused]);

  const use3D = webgl && !lost && !textMode;
  useCardZone(use3D);

  // Accounts and progress load after the scene is up, so they never compete with the first paint.
  useEffect(() => {
    if (use3D && !sceneReady) return;
    const id = whenIdle(() => {
      if (accountsMode !== 'off') void bootAccounts();
      void startProgress();
    });
    return () => cancelIdle(id);
  }, [use3D, sceneReady]);

  // The iPhone “add to Home Screen” tip, once the sea is up (decided once per visit).
  const ready = sceneReady || !use3D;
  useEffect(() => {
    if (ready && takeInstallHint(window, INSTALL_HINT_KEY, helpSeenAtStart)) setInstallHint(true);
  }, [ready]);

  // Arrived on a topic's address: its introduction, once the sea is up.
  useEffect(() => {
    if (ready) introduceLandingTopic();
  }, [ready]);

  // Keyboard: “/” jumps to search, “S” saves the focused pearl, “L” unthreads it into its letters,
  // “P” plays it (Shift+P: its sentence), Backspace goes back to the previous word, “F” toggles
  // fullscreen where the browser allows it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (typing || e.altKey || e.ctrlKey || e.metaKey || document.body.dataset.modal) return;
      if (e.key === '/') {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('.search input')?.focus();
      } else if ((e.key === 's' || e.key === 'S') && accountsMode !== 'off') {
        e.preventDefault();
        void toggleSave(useDurar.getState().order[0]);
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        openAnatomy(useDurar.getState().order[0]);
      } else if (e.key === 'p' || e.key === 'P') {
        // P plays the focused word, Shift+P its (first) example sentence.
        e.preventDefault();
        const slug = useDurar.getState().order[0];
        const sentence = e.shiftKey;
        withVoice((m) => m.playWord(slug, WORD_BY_SLUG.get(slug)?.ar ?? '', sentence));
      } else if (e.key === 'w' || e.key === 'W') {
        // The harder words of the focused card's sentences (only cards that have some).
        const slug = useDurar.getState().order[0];
        if (document.querySelector('[data-testid=words-button]')) {
          e.preventDefault();
          openWords(slug);
        }
      } else if (e.key === 'Backspace') {
        // Back to the previous word.
        e.preventDefault();
        useDurar.getState().previous();
      } else if ((e.key === 'f' || e.key === 'F') && (isFullscreen() || offersFullscreen())) {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const firstUse = useCallback(() => setTouched(true), []);
  const notice = !webgl || lost ? NO_WEBGL : undefined;
  const textView = <TextView notice={notice ?? (textMode ? undefined : NO_WEBGL)} onFirstSwipe={firstUse} />;

  return (
    <div className="app" data-ready={fontsReady || undefined}>
      <main className="stage">
        {use3D ? (
          fontsReady && (
            <SceneBoundary fallback={textView} onError={() => setLost(true)}>
              <Suspense fallback={null}>
                <Experience
                  quality={quality}
                  reducedMotion={reducedMotion}
                  onFirstSwipe={firstUse}
                  onContextLost={() => setLost(true)}
                  onReady={() => setSceneReady(true)}
                />
              </Suspense>
            </SceneBoundary>
          )
        ) : (
          textView
        )}
        {use3D && (
          <canvas
            className="crisp-text"
            aria-hidden="true"
            width={0}
            height={0}
            ref={(el) => {
              crispText.el = el;
            }}
          />
        )}
        {use3D && (
          <div
            className="save-anchor"
            data-visible="false"
            ref={(el) => {
              saveAnchor.el = el;
            }}
          >
            <CardActions slug={focused} speakers save={!APP} />
          </div>
        )}
        {use3D && APP && (
          // The app's save pearl, inside the card's top-right corner (the owner, 10 Dec 2026: "Move the saving
          // peral inside the card on the top right"); src/scene/SaveAnchor.tsx keeps it there.
          <div
            className="corner-anchor"
            data-visible="false"
            ref={(el) => {
              cornerAnchor.el = el;
            }}
          >
            <SaveButton slug={focused} />
          </div>
        )}
        {use3D && APP && ready && (
          // The report flag, in the card's other top corner (the owner, 23 Dec 2026: "a little report button
          // for the card or a flag so they report something is not correct").
          <div
            className="report-anchor"
            data-visible="false"
            ref={(el) => {
              reportAnchor.el = el;
            }}
          >
            <Suspense fallback={null}>
              <ReportButton slug={focused} />
            </Suspense>
          </div>
        )}
        {use3D && APP && voice && <voice.CardSpeakers slug={focused} />}
        {use3D && <WordTapHint />}
        <Announcer />
        {ready && (
          <Suspense fallback={null}>
            <WordFacts />
          </Suspense>
        )}
      </main>

      <div className="topbar">
        <header className="corner-left">
          <a className="brand" href="/" onClick={linkHandler('/')}>
            <span className="brand-ar" lang="ar">
              دُرَر
            </span>
            <span className="brand-en">Durar</span>
          </a>
          <AccountMenu />
          <HelpBox ready={ready} textToggle={webgl && !lost} />
          <LangButton />
          <FullscreenButton />
        </header>
        <SearchBar />
        <div className="topbar-break" />
        {APP && ready && (
          <Suspense fallback={null}>
            <Journey />
          </Suspense>
        )}
        {use3D && <PearlLabel />}
        <TopicPicker />
      </div>
      <ProgressNote />
      <SwipeControls onUse={firstUse} />
      <DragLabel />
      <Suspense fallback={null}>{ready && <SwipeNudge used={touched} />}</Suspense>
      {installHint && (
        <Suspense fallback={null}>
          <InstallHint />
        </Suspense>
      )}

      <div className="view-toggles">
        {webgl && !lost && (
          <button type="button" className="mode-toggle" onClick={() => setTextMode(!textMode)} aria-pressed={textMode} data-testid="mode-toggle">
            {textMode ? 'Immersive view' : 'Text-only view'}
          </button>
        )}
        {voice && !APP && <voice.SlowToggle />}
      </div>
      {voice && <voice.VoiceStatus />}

      {/* Same markup as the static boot screen in index.html, so the hand-off is seamless. */}
      <div className="boot" aria-hidden="true" data-gone={sceneReady || !use3D || undefined}>
        <span className="boot-ar" lang="ar">
          دُرَر
        </span>
        <p className="boot-en">Arabic words, like pearls</p>
      </div>
    </div>
  );
}
