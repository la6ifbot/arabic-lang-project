# The iPhone app

Durar as an App Store app: the same site, wrapped by [Capacitor](https://capacitorjs.com) so it runs from
the phone itself. Decided 6 Dec 2026: **free first, Durar Plus later**: launch free, then add a paid
"Durar Plus" with app-only extras in the first update. The words stay free, as on durar.space.

## The plan

| Step | What | Needs |
| --- | --- | --- |
| **1** | Wrap the site as an app, build it on GitHub's Mac, open it in the iPhone simulator, swipe, screenshots | Nothing (free) |
| 2 | Apple Developer account, test on a real iPhone with TestFlight; sign-in fixed for the app (Google in a sign-in sheet, Sign in with Apple), email sign-up pointed at durar.space | Apple Developer Program, €99 a year (Lativ's call) |
| 3 | App-only features, so Apple doesn't see "just a website" (guideline 4.2): works offline, daily-word notification, home-screen widget, small vibrations on swipes | — |
| 4 | App Store listing (screenshots, English and Arabic text, privacy answers, age rating), send to Apple | — |
| 5 | Durar Plus in the first update: quiz mode, extra collections, widget styles (to be decided) | Apple's paid apps agreement, bank and tax details, trader status (contact details shown on the EU App Store) |

## How it fits together

- `capacitor.config.ts`: the app's ID (`space.durar.app`, permanent once registered with Apple), name and
  background colour.
- Apple Developer team `YZNWYJ5DN3` (Lativ's, active since 7 Dec 2026) is set in the Xcode project, so
  Xcode signs with it automatically when the app goes on a real iPhone. Simulator builds aren't signed.
- `npm run build:ios`: builds the site (`vite build`, without the per-word SEO pages, which the app never
  opens) and copies it into `ios/App/App/public` (not kept in git).
- `ios/`: the Xcode project. Capacitor itself comes from GitHub through Swift Package Manager
  (`ios/App/CapApp-SPM/Package.swift`, written by Capacitor; don't edit it by hand).
- `scripts/ios-assets.mjs`: draws the app icon (1024 × 1024, no transparency) and the launch image (the
  pearl on #020b14) from `public/favicon.svg`. Run it by hand after changing the favicon.
- `.github/workflows/ios.yml` + `scripts/ios-simulator.sh`: on GitHub's macOS machine, build the app,
  install it on a simulated iPhone 17 Pro and take a screenshot of its icon on the home screen (about
  20 minutes). Runs on pull requests that change the app's files. By hand (Actions → **iOS app** → Run
  workflow) it can also open the app for one screenshot: tick "Also open the app". Results: the run's
  summary page, and the **ios-simulator** download at the bottom.
- **The simulator test is limited on purpose.** GitHub's Mac has no graphics chip: while the sea
  first loads, the whole simulator crawls (a screenshot took 8 minutes on 6 Dec, then seconds), and
  4 of the first 8 runs lost the machine while the app was open, even briefly. A swipe robot
  (Maestro) was tried and dropped for that reason. Swipes and sound are checked on a real iPhone
  through TestFlight (step 2); the swipe rules themselves are tested in the browser
  (tests/gestures.spec.ts). The screenshots of the app open came from runs 3, 4 and 7.

## Trying it on a Mac

Any Mac with Xcode can run the app in its own simulator, with a real graphics chip, so the sea,
swipes and sound work as on a phone. Nothing else needs installing.

1. Get a fresh copy: on GitHub, **Actions** → **iOS app** → **Run workflow** → **Run workflow**
   (or use the newest run). About 10 minutes in, the run page lists **durar-xcode-project** under
   Artifacts: download it and double-click the zip.
2. In the unzipped folder, open **App** and double-click **App.xcodeproj**. Xcode opens and fetches
   Capacitor from GitHub (shown at the top; it takes a minute the first time).
3. At the top of the window, click the device name and pick **iPhone 17 Pro** under iOS Simulators.
4. Press **▶** (or ⌘R). The simulator opens with Durar. Swipe by dragging with the mouse; sound plays
   on the Mac's speakers.

On a real iPhone (cable, Developer Mode, the team's signing) once the Apple Developer account is
active: step 2.

## Choices made in step 1

- **Capacitor 8** (8.6.3), not 9: Capacitor 9 came out on 30 Nov 2026 and needs Node 24; the site
  builds on Node 22.
- **iPhone only** for now. iPads can still run it as an iPhone app. Adding iPad later means iPad
  screenshots for the store and testing on an iPad.
- **No accounts in the app yet**: the app build has no Supabase settings, so sign-in is hidden (as on any
  build without them). Step 2 adds them along with the sign-in changes Apple and Google require.
- **Email sign-up** calls `/api/...` on the same address, which inside the app is the phone itself:
  step 2 points it at durar.space.
- Audio and pictures already load from img.durar.space, so they work in the app when online.
