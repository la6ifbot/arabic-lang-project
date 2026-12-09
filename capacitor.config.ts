import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The iPhone app (docs/IOS-APP.md): the same site, built by `npm run build:ios` into dist/ and copied
 * into ios/App/App/public, so it runs from the phone itself rather than loading durar.space.
 * The app ID is permanent once the app is registered with Apple.
 */
const config: CapacitorConfig = {
  appId: 'space.durar.app',
  appName: 'Durar',
  webDir: 'dist',
  // The sea's darkest blue (manifest background_color), so nothing flashes white while the page loads.
  backgroundColor: '#020b14',
  ios: {
    // The page already pads itself for the notch and home bar (viewport-fit=cover + safe-area insets).
    contentInset: 'never',
    // The page itself never scrolls or bounces, like an app screen (lists inside it still scroll).
    // In the first TestFlight build it could be left zoomed and shifted (src/lib/nativeApp.ts).
    scrollEnabled: false,
    // A held finger on a link opens no preview of the page (8 Dec 2026: no web-page behaviour).
    allowsLinkPreview: false,
  },
  plugins: {
    // The official keyboard plugin (9 Dec 2026): when the keyboard opens, the page shrinks to the
    // space above it, so a window with a form (sign-in, Pearl of the Day by email) sits above the
    // keyboard instead of under it. Without it the keyboard covered the field being typed in.
    Keyboard: {
      resize: 'native',
      style: 'DARK',
    },
  },
};

export default config;
