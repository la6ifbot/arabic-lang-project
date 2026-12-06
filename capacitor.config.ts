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
    // Debug builds log the page's console to the device log, which CI reads (.github/workflows/ios.yml).
    loggingBehavior: 'debug',
  },
};

export default config;
