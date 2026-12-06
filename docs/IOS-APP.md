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
- `npm run build:ios`: builds the site (`vite build`, without the per-word SEO pages, which the app never
  opens) and copies it into `ios/App/App/public` (not kept in git).
- `ios/`: the Xcode project. Capacitor itself comes from GitHub through Swift Package Manager
  (`ios/App/CapApp-SPM/Package.swift`, written by Capacitor; don't edit it by hand).
- `scripts/ios-assets.mjs`: draws the app icon (1024 × 1024, no transparency) and the launch image (the
  pearl on #020b14) from `public/favicon.svg`. Run it by hand after changing the favicon.
- `.github/workflows/ios.yml` + `scripts/ios-simulator.sh` + `ios/maestro/first-look.yaml`: on GitHub's
  macOS machine, build the app, open it on a simulated iPhone 17 Pro, wait for the sea, swipe right,
  right, left with [Maestro](https://maestro.dev), and keep screenshots and the page's console log.
  Runs on pull requests that change the app's files, or by hand: Actions → **iOS app** → Run workflow.
  Results: the run's summary page, and the **ios-simulator** download at the bottom of it.
  It is slow (40–60 minutes): GitHub's Mac has no graphics chip, so while the sea first loads the
  whole simulator crawls for several minutes (a screenshot took 8 minutes on 6 Dec, then seconds).
  The check waits for it to settle. It passes when the app builds, installs and opens; the swipes
  are a bonus, since the swipe rules are tested in the browser and a real iPhone is the true test.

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
