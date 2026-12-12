# The iPhone app

Durar as an App Store app: the same site, wrapped by [Capacitor](https://capacitorjs.com) so it runs from
the phone itself. Decided 6 Dec 2026: **free first, Durar Plus later**: launch free, then add a paid
"Durar Plus" with app-only extras in the first update. The words stay free, as on durar.space.

## The plan

| Step | What | Needs |
| --- | --- | --- |
| **1** | Wrap the site as an app, build it on GitHub's Mac, open it in the iPhone simulator, swipe, screenshots | Nothing (free) |
| 2 | Apple Developer account, test on a real iPhone with TestFlight (working since 7 Dec 2026, see below); sign-in fixed for the app (Google in a sign-in sheet, Sign in with Apple), email sign-up pointed at durar.space | Apple Developer Program, €99 a year (the owner's call) |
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

## TestFlight (step 2)

- `.github/workflows/ios-testflight.yml` + `scripts/ios-testflight.sh`: builds the app, signs it with
  The owner's Apple team (`YZNWYJ5DN3`) and uploads it to App Store Connect, where it shows up in TestFlight
  5–30 minutes later. **By hand only, when the owner says so** (Actions → **iOS TestFlight** → Run
  workflow): since 8 Dec 2026 several fixes go into one build, rather than a build for every change.
  Never for pull requests: it uses the API key.
- Signing is automatic: Xcode gets the certificates and profiles from Apple with the App Store Connect
  API key ("GitHub builds", role Admin, which cloud signing needs). The key is in the repository's
  secrets `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` and `APP_STORE_CONNECT_KEY` (the
  .p8 file's text), put there by the owner; nobody else has seen it. A new key replaces it the same way.
- The archive is built unsigned and signed once, for the App Store, at export: signing the archive
  itself wanted a development profile, which Apple only makes once the team has registered iPhones.
- It runs on GitHub's **Intel** Mac (`macos-15-intel`): on 7 Dec the Apple-chip Macs were so busy
  that three runs in a row got none. That Mac has Xcode 26.3 (iOS 26.2 SDK). **Before April 2027**
  Apple wants apps built with Xcode 27 (warning ITMS-90725 on the first upload), which will likely
  need the Apple-chip Mac (`macos-26`) again.
- After the upload, a second job (`scripts/ios-testflight-status.mjs`, on Linux) asks App Store
  Connect every 30 seconds until Apple has processed the build and the testers can install it; the
  run is green only then, and its summary says what happened.
- First upload: build 2612071547, 7 Dec 2026, delivered with only the ITMS-90725 warning.
- Build numbers are the upload time in UTC (`2612071530` = 7 Dec 2026, 15:30), so each is higher than
  the last. The version (1.0) is `MARKETING_VERSION` in the Xcode project.
- `ITSAppUsesNonExemptEncryption = false` in Info.plist: the app only uses the system's own HTTPS, so
  TestFlight doesn't ask about encryption for every build.
- App Store Connect: the app is **Durar · Arabic Words** ("Durar" alone was taken); the name under the
  icon on the phone stays Durar.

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

## The whole sea, shuffled; the seas are topics (11 Dec 2026)

The owner, asked what a shuffle mode should do: "make the whole sea a random. Indicate that to the user. Also
somehow write topic so the user knows that the sea is topics". In the app: choosing The whole sea deals a
new random order each time, from a random card (`topicOrder` in src/state/store.ts), not from today's
pearl; known words still sink and return on their schedule. The sea menu's whole-sea line reads "⤮ The
whole sea · shuffled", its button shows the same mark while the whole sea is chosen, and the menu opens
with "المواضيع · TOPICS" (src/ui/TopicPicker.tsx). Previous still goes back to the card that was on
screen when it belongs to the new sea. The website is unchanged.

## Hold a speaker to hear it slowly (11 Dec 2026)

The owner: Slow voice's place in the “?” menu "doesnt make any sense"; of the options, "Hold a speaker". In
the app a tap on any speaker plays at normal speed, and pressing it for 0.42 s plays it once at three
quarters speed, from the start (src/ui/Voice.tsx `HOLD_MS`, src/lib/voice.ts `play(…, slowly)`). The
app has no Slow voice setting any more (the “?” menu says "Hold a speaker…" instead), so no one is left
stuck on slow; the website keeps its Slow voice.

## Asking for a rating (12 Dec 2026)

Preparing the launch, the owner chose to add Apple's own rating prompt ("Enjoying Durar?"), the only one
App Review allows (5.6.1). A plugin of the app's own, with no outside package: ios/App/App/ReviewPlugin.swift
(`DurarReview.requestReview`, StoreKit's `AppStore.requestReview` from iOS 16, `SKStoreReviewController`
before), registered by `DurarBridgeViewController` (SceneDelegate.swift). src/lib/reviewPrompt.ts decides
when: right after a good moment (a word built in Build the word, or a word swiped up as known), from someone
who has used the app on 4 different days or built 3 words, at least 2 days after the first start, and at most
once per app version. iOS adds its own limits (three times a year per person) and **never shows it in
TestFlight**, so it can only be seen once the app is on the App Store.

## The daily reminder (11 Dec 2026)

The owner: "send a notification daily from the time that user choose ... about the word of the day". In the
app's “?” menu, **Daily reminder** (src/ui/ReminderToggle.tsx): off until turned on; on, a time beside
it (iOS's own wheel), remembered on the phone (src/lib/reminderSetting.ts). Turning it on asks iOS once
for leave to notify; if refused it stays off and says where to change that (Settings → Durar).

Nothing leaves the phone and there is no server: Capacitor's notification plugin
(`@capacitor/local-notifications` 8.3.1, loaded only inside the real app) schedules the next 30
reminders on the phone (iOS keeps at most 64 waiting), each with the Pearl of the Day of its moment
(shared/pearlOfTheDay.ts: the same word as the widget, the site and the email) in the menus' language,
and again at every start, change of setting or of language (src/lib/dailyReminder.ts). A tap opens
that word. Widget, reminder and email are each optional: the owner asked whether a widget makes the others
needless; they do different jobs (the widget waits to be seen, the reminder calls at a chosen time,
the email is for the inbox and the website), so each person chooses.

**Telling people about the widget** (the owner: "tell the users that they can add the widget from a little
section at the bottom and show them a little preview of it"; chose the foot of the “?” menu): the app's
“?” menu ends with a small preview of the widget showing today's word, "Today's word on your Home
Screen", which opens to the three steps for adding it (src/ui/WidgetTip.tsx, loaded with the open menu,
not at first paint). English and Arabic.

## The widget: Pearl of the Day (10 Dec 2026)

The owner: "the gadget should display a word everyday in a minimalistic way and very mindfull gadget kind
of. with aviable sizes as like standards." A WidgetKit extension, `DurarWidgetExtension`
(ios/App/DurarWidget, bundle ID `space.durar.app.widget`, iOS 17 and later; the app itself still runs
from iOS 15), embedded in the app.

- **Sizes:** Home Screen small (the word and how to say it), medium (with its meaning, under "Pearl of
  the Day", and since 12 Dec 2026, under a hairline, the sentence that uses it and its translation:
  The owner, "I want this size of widget to also include the sentence") and large (with a sentence that
  uses it and its translation); Lock Screen a line (the word and its meaning) and inline beside the date. The deep sea of the app behind, a small lit pearl, the
  Arabic in the site's Noto Naskh, the English in Apple's serif.
- **The day's word is the site's.** `npm run build:ios` runs scripts/ios-widget.mjs, which writes
  `widget-words.json`: the Pearl of the Day for the next 400 days from the build day, by the same
  schedule as the site and the email (shared/pearlOfTheDay.ts), and each word's lines; and the
  trimmed Noto Naskh as TrueType (`NotoNaskhArabic.ttf`). Neither is committed. The widget changes
  word at midnight in Amsterdam; past the 400th day it starts the list again (any app update renews it).
- **Signing:** the archive is built unsigned and the export signs the app and the widget together, so
  the widget's bundle ID is registered by Xcode on the first TestFlight build (`-allowProvisioningUpdates`).
  If Apple refuses that, register `space.durar.app.widget` once under Certificates, Identifiers &
  Profiles → Identifiers. (It wasn't needed: build 2612111540 registered it by itself.)
- **A tap opens its word** (11 Dec 2026; the owner: tapping it opened the app on another card, "should it
  match it?"): the widget links to `durar://word/<slug>` (the slug is the sixth field of each word in
  widget-words.json); the app registers the `durar` scheme (ios/App/App/Info.plist) and, through
  Capacitor's App plugin (`@capacitor/app` 8.1.2, loaded only inside the real app), brings that word
  up whether it was closed or open (src/lib/appLinks.ts, started in src/main.tsx).

## Sign-in in the app (9 Dec 2026)

The owner: "add the login to the app". The app now signs in to the same accounts as durar.space, so saved
words and progress follow the diver between the app and the website.

- **Email and password only, for now.** Google refuses sign-in inside an app's web view (and the
  page would leave the app for Safari and land on the website), and App Store rule 4.8 asks an app
  that offers Google to offer Sign in with Apple too. Both can come later, with a native sign-in
  sheet (`AuthModal.tsx` hides Google in the app).
- **The robot check runs on a page from durar.space.** Cloudflare's Turnstile can't run at the app's
  address (capacitor://localhost): it needs an http(s) page on the site key's hostnames, and
  Cloudflare's advice for apps is to show a page from your own domain. So the app's forms frame
  `https://durar.space/app-check` (`public/app-check/`), which runs the check and hands each token to
  the app (`src/lib/turnstile.ts`, `frameApi`). Only the app may frame that page (`vercel.json`:
  its own rule, `frame-ancestors capacitor://localhost`); every other page still refuses all frames.
  **The website must be deployed with this first** (merging does it), or the app's check fails.
- **Email links open the website.** The confirmation and new-password emails link to durar.space
  (`returnUrl` in `src/account/urlState.ts`), which opens in Safari: the link confirms the email (or
  sets the password) there, and the diver comes back to the app and signs in. The forms say so.
  Opening those links in the app itself (Universal Links) is a later step.
- **The Pearl of the Day switch** asks durar.space's `/api/subscribe` (`src/lib/emailApi.ts`), which
  lets the app read its answers, and only the app (`server/cors.ts`).
- **Deleting the account** (which Apple requires in apps with accounts) already works in the app: it
  goes straight to Supabase.

**The owner's one-time step** (the website has these in Vercel; the iPhone build needs its own copy).
They are public by design (they ship in the site's JavaScript), so they go in as *variables*:

1. Vercel → the project → Settings → Environment Variables: open each of `VITE_SUPABASE_URL`,
   `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY`, `VITE_DATA_REGION`, `VITE_CONTACT_EMAIL`
   (Production) and copy its value.
2. GitHub → the repository → Settings → Secrets and variables → Actions → **Variables** tab → New
   repository variable: the same name, the copied value. Five times.
3. The next TestFlight build has sign-in. Without them it is built with sign-in hidden, and the run
   says so with a warning.

**Before the App Store** (not needed for TestFlight): App Store Connect → the app → App Privacy must
list the email address (linked to the user, for app functionality) and the saved words and progress.
All of it, with the listing in English and Arabic and the steps, is in docs/app-store/LISTING.md (12 Dec
2026); the app's privacy manifest is ios/App/App/PrivacyInfo.xcprivacy (no tracking; those three data
types; and the file plugin's file dates, reason C617.1), and scripts/app-store-shots.mjs makes the
screenshots.

## Calligraphy, a game and the word's story in the letters window (12 Dec 2026)

The owner, of the empty space under the letters: "fill something interesting and creative about the word";
from the ideas, the calligraphy styles, "build the word" (tap the letters in order), and the word's
story "presented in a hidden way", as the game's reward. In the app's letters window, before a letter
is chosen (src/ui/WordExtras.tsx, loaded with the window, not at first paint):

- **The word in five calligraphy styles**, changing every few seconds (not with reduced motion); swipe
  or tap a dot. Naskh and Ruqʿa are the site's own faces; Amiri, Reem Kufi (Kufi) and Rakkas are trimmed
  to the headwords' letters by scripts/subset-calligraphy.mjs (src/assets/fonts/calligraphy-*.woff2, 59
  kB in all) and loaded with the window; all three are OFL and on the credits page. The owner also asked
  for Thuluth and Diwani: there is no openly licensed font for either, so they wait for a bought licence.
- **Build the word**: its letters float scrambled as pearls; tap them in order (any pearl with the next
  letter's shape and marks). A wrong one shakes; the word grows, joined, as it's built. Finished, it is
  read aloud and a shell opens on its pearl: where the word comes from (its `etymology`, 102 words), or
  else its root (src/data/roots.json: the root's meaning and relatives, and the Durar cards from the
  same root, which open that card), or else its meaning.

## Windows in the middle (11 Dec 2026)

The owner, build 2612111540, of the “?” menu: "Optimize this menu. Center it. Remove the spaces from it.";
of the account menu: "Optimize this menu, center it."; of the letters window: "Bring all these opened
windows in the middle. Make it also one size". In the app: the “?” menu and the account menu open in
the middle of the screen (styles.css, `:root[data-app] .help-box, .acct-menu`), the “?” menu with
less space between its lines and its settings and links centred; the letters window opens in the
middle too, not over the word (`APP` in src/ui/Anatomy.tsx), always 590 points tall at most (or the
screen less 120), its details scrolling inside if long (anatomy.css). The website is unchanged.

## Menus in Arabic (10 Dec 2026)

The owner (9 Dec 2026): "add arabic langague to the menus and help and bout durar in arabic", then, of
the options: the iPhone's language "is cool. But its not really visible", and "Just the menus and
login".

- **In Arabic, right to left:** the “?” menu (the app's own list, with no keyboard hints), “What is
  Durar?”, the account menu and its “Sign in” button, the sea menu's “عن …” item, and the sign-in
  window with its error messages. From build 2612100649 (the owner: "The guided tour is still in english
  even when aravic is selected") also the walk-through and the one-time “tap the word” hint. The
  cards, the buttons under the card and their drag labels, Words to learn and My Pearls stay in
  English; names of English buttons stay English inside the Arabic text (“وزرّ Previous …”), each
  kept in one piece (`<bdi>`, or Unicode isolates in plain strings) so the words stay in order. The
  website is always English.
- **Which language:** the iPhone's, at first. The app now declares English and Arabic
  (`CFBundleLocalizations` in ios/App/App/Info.plist), so iOS tells the page the phone's language,
  and the iPhone's Settings app gains a Language choice for Durar. A small **EN | ع** toggle switch
  beside “?” (src/ui/LangButton.tsx) switches, remembered on the phone. It was a single ع / EN button
  until the owner found it "confusing. Make it like a switch" (10 Dec 2026); its ع is in the site's Arabic
  face, like the logo. To keep the top bar on one line (the Arabic “Sign in” is longer) the app's
  corner has 6-point gaps and the search may narrow to 96 points; its hint is in the menus' language
  only ("Search" or "ابحث").
- **How it's written:** each text sits beside its English in the code, `t('Sign in', 'تسجيل الدخول')`
  (`useT` in src/lib/uiLang.ts), so a wording can be fixed in place; account errors in
  src/account/errors.ts (`MESSAGES_AR`). The owner to read the Arabic through.

## My Pearls, and a word left out (9 Dec 2026)

The owner, after signing in on build 2612091350 ("login works perfectly"):

- **My Pearls is only the saved pearls.** "Simplify the account page. What is in the deep. Just make
  it as the saved pearls." The app's `/library` is `src/pages/SavedPearlsPage.tsx`: the words you
  saved, newest first, each opening its card, with a quiet ✕ to let one go (and Undo). No "in the
  deep" or "still learning", no progress dots or return dates, no sorting or topic filters. Signed out
  it asks you to sign in; with none saved it says to tap the small pearl on a card. "Reset my
  progress" stays in the account menu. The website keeps `LibraryPage.tsx`.
- **زَبَرْجَد (zabarjad) is left out of the app.** "Remove this word." `inApp()` in `src/lib/words.ts`
  keeps it out of every deck (`topicSlugs`, which also feeds the words that come back for review) and
  out of search. It stays in the data, so the website, the daily email and the Pearl of the Day
  schedule are unchanged (taking a word out of the data would move later days of the schedule); its
  day there is 24 Jan 2028. A link to `/word/zabarjad` still opens it, and a saved one still shows in
  My Pearls.

## Where the app differs from the website

Found on the owner's iPhone in the first TestFlight build (7 Dec 2026). Each change is for the app only
(`isNativeApp()` in `src/lib/nativeApp.ts`, or `capacitor.config.ts`); durar.space stays as it is.

- **No fullscreen button.** The app is already full screen; its web view allowed the button anyway,
  then showed its own "is in full screen" banner and put the top bar under the clock.
- **The page never zooms or scrolls.** Tapping the search box (15px text) made iOS zoom the page in by
  16/15 and leave it zoomed and shifted. The app adds `maximum-scale=1, user-scalable=no` to the
  viewport, and `scrollEnabled: false` stops the page itself from scrolling or bouncing (lists inside
  it still scroll). iPhone Safari zooms on the search box too; that is left for a website change.
- **No "add to Home Screen" tip** (it counts as the installed app).
- **The walk-through's "See its letters" box frames the whole word.** On the website it is a fifth of
  the card high around the word's centre, which cuts off the bottom of the word; in the app it uses the
  band the transliteration and word cover (`data-head-band`, src/scene/SaveAnchor.tsx). App only for
  now, by the owner's choice (7 Dec 2026).

From the second test (8 Dec 2026), app only too (`<html data-app>` for styles, set by `markApp()`):

- **The letters panel keeps 16px clear of the screen's sides.** On phones dialogs are edge-to-edge
  sheets, but this panel floats over the card; the letters' size allows for the narrower panel.
- **The card text is drawn at the screen's full 3×.** At the website's 2× it looked blurred on the
  iPhone, and the sharp 2D copy (`CrispText.tsx`) didn't show there (it does in Chrome; not yet known
  why in Safari's engine). `Runtime.tsx` still lowers the resolution if the phone struggles.
- **Words to learn instead of Hard words** (the owner: "I want the user to feel it's easier to learn, not
  harder"). The book under the card gives one everyday word from each sentence
  (`src/data/learn.json`, all 593 sentences), in a centred box (laid out as the third test below
  describes; the word is found in its sentence by `src/lib/hardWords.ts`).
  The website keeps Hard words (`glosses.json`); the app's list loads only in the app.
  How the words were picked, so new words follow the same rules:
  1. An everyday word a learner meets often (house, water, day, big, to write), never the card's own
     word or one from its root, and never a name.
  2. A noun, verb or adjective where the sentence has one; a little word (I, we, after, then) only when
     it has nothing else easy.
  3. `w` as the sentence writes it, `ar` the dictionary form with its vowels (a verb's past "he"
     form, a noun's singular), `en` short, as Hans Wehr gives it; a plural is named in brackets.
  4. Repeats across cards are fine: seeing a word again is how it sticks.
- **Swiping can't get stuck.** On the owner's iPhone swiping once stopped for good (buttons still worked):
  the page had seen a finger land but never lift, so every new touch counted as the second finger of a
  pinch. The app forgets the fingers on record when a touch lands with no other finger down, and when
  it is left (`src/scene/useSwipeInput.ts`).

Made to feel built for the iPhone (the owner, 8 Dec 2026: "optimise it more"):

- **Haptics** (`src/lib/haptics.ts`, the official `@capacitor/haptics` plugin): a light tap when a
  card turns, a success tap for "I know it". The plugin's code loads only in the app.
- **Save image** (10 Dec 2026; the owner: saving the card worked on the website, not in the app). The
  app's web view can't download a file, so the share menu's “Save image” writes the signed card
  image to the app's cache folder (`@capacitor/filesystem` 8.1.6) and hands it to iOS's share sheet
  (`@capacitor/share` 8.0.3), whose “Save Image” puts it in Photos (`saveImageInApp` in
  src/share/share.ts). iOS asks once for leave to add to Photos, with the line in Info.plist
  (`NSPhotoLibraryAddUsageDescription`). Both plugins load only when it is used.
- **Portrait only** on iPhone (Info.plist); the website still turns with the phone.
- **Always dark** (`UIUserInterfaceStyle` Dark in Info.plist, like the site): the clock and battery stay
  white, and the keyboard and share sheet are dark, even when the phone is in light mode.
- **No web-page long-press behaviour**: a held finger selects no text and opens no copy menu or link
  preview (`:root[data-app]` in styles.css, `allowsLinkPreview: false`). The search box still types.

From the third test (build 2612082245, 9 Dec 2026):

- **The line under the headword keeps clear of the word, with no pearl.** On هَجِير it sat right under
  the kasra and yāʾ, and its small pearl looked like a letter's dot, which a learner could read as part
  of the word. In the app the line starts below the headword's lowest mark (measured with
  `actualBoundingBoxDescent`, `src/lib/cardTexture.ts`) and has no pearl.
- **Next turns a card away the way Previous does.** A card sent away by Next (button or swipe) went to
  the back of the queue, out of the cards drawn, so it vanished at once, while Previous's card glided
  off to the side. In the app the turned-away card now glides off to the right (Previous's goes left),
  then fades (`CardField.tsx` keeps it drawn for `LEAVE_MS`, `PearlCard.tsx` moves it).
- **A plainer Words to learn window.** the owner found the first one bad, with its "One everyday word…"
  line. No intro line and no boxes inside the box now: for each sentence the word comes first, large,
  with its meaning, then the sentence with the word underlined, then its English. Hans Wehr is named
  once, at the end (`WordsDialog.tsx`, the `.learn-*` styles). The tour and the "?" help no longer say "everyday" either.
- **Pressing a speaker again plays smoothly.** On the owner's iPhone the voice sometimes lagged on a
  repeat press: the app rewound the clip it had just played, and Safari's engine can hitch when a sound
  is rewound and played again. In the app a clip is never rewound: once it ends or is stopped, a fresh
  copy starts loading from the browser's cache, and the next press plays that copy from the start. The
  speed is set only when it changes (`src/lib/voice.ts`; the website still rewinds).

From the fourth test (build 2612090825, 9 Dec 2026), the owner's screenshots of Sign in, What is Durar?
and Pearl of the Day by email: "fix these misalignments":

- **The keyboard no longer covers a window.** The app had nothing that made room for the keyboard,
  so it slid over the sign-in and email forms and hid the field being typed in. The official keyboard
  plugin (`@capacitor/keyboard` 8.0.6, `resize: 'native'` in `capacitor.config.ts`) now shrinks the
  page to the space above the keyboard, and the window sits there. The plugin also hides the
  keyboard's ▲ ▼ ✓ bar (its default, seen in build 2612091058); the keyboard closes with its return key
  or a tap outside the field, and iOS's Passwords bar still shows.
- **Windows float clear of the screen's edges.** On phones a window was a sheet glued to the bottom
  edge, so its border ran down the screen's sides and round its curved corners. In the app every
  window is a rounded box 12 points in from the edges and the notch, centred like Words to learn, and
  never taller than the room it has, so with the keyboard open it scrolls inside (`styles.css`,
  `:root[data-app] .modal`). The website keeps its sheet.
- **The transliteration reads clearly.** On the هَبُوب card the owner asked for "habūb" to be bigger, and
  why it was blurred. It was a fine italic at about 16 points in a see-through colour, painted onto the
  3D card as a picture that the phone resizes a little, which softens thin strokes. In the app it is a
  third larger (56 instead of 42 per 900 of the card's width), brighter, and outlined with a hairline
  in its own colour so its strokes keep their weight (`cardTexture.ts`; only the 500 weight of the font
  is loaded, and a faked bold smudges). The website keeps the old size.

From build 2612091058 (9 Dec 2026), the owner's screenshot of Sign in above the keyboard:

- **The window's pearly edge stays on the box.** Sign in was a little too tall for the room above the
  keyboard, so it scrolled, and its edge (a layer laid over the box, `.modal::before`) scrolled with
  the text: a stray curved line ran through the privacy note, and the ✕ and pearl went out of sight.
  In the app the edge is now the box's own border, painted by its background (a dimmed conic gradient
  in the border box), which stays put while the content scrolls.
- **Windows fit above the keyboard.** When the page is under 620 points tall (the keyboard is open),
  a window drops its small pearl and some top padding, and its title keeps clear of the ✕. Sign in
  then fits above an iPhone 17 Pro's keyboard without scrolling; on smaller phones it scrolls cleanly.

From build 2612091350 (9 Dec 2026), the owner, with a screenshot of the دَوَّامَة card: "I want the text on
the card to not have any blur at all." (Signing in worked: the screenshot shows the account's initial.)

- **The 3D scene keeps the phone's full sharpness.** The scene's `<Canvas dpr={1}>` puts 1× back each
  time the app re-renders it (every new card, since App passes it fresh callbacks), and `Runtime.tsx`
  only set its own ratio again when the phone was struggling. So on a fast iPhone the whole sea and its
  cards were drawn at a third of the screen's sharpness after the first swipe. In the app `Runtime.tsx`
  now puts its own ratio back on the next frame (it still lowers it, to 1.5× at least, if the phone
  struggles).
- **A resting card's text is always the sharp copy** (`CrispText.tsx`), drawn straight at the screen's
  pixels, even when the scene is at the screen's own 3×: the 3D card's text is a picture the phone
  resizes, which softens small letters. It is drawn at the card's real size, zoom included, and redrawn
  after a 2% change, so a zoomed card's text is never stretched.
- **No glow round the Arabic word** in the app: that soft halo was itself a blur.
- While a card moves (a swipe) its text is the 3D picture for that moment, as before. From build
  2612092120 (the owner: the text went "from blurry to clear when its touched and while it's
  withdrawling from behind"), in the app: the sharp copy stays while a finger moves the card (it
  follows the card's place, tilt and curve every frame), and is only swapped out when the card
  leaves; a card coming forward reaches focus about three times sooner, and its depth blur falls
  away early (`APP_SHARP` in src/scene/cardMaterial.ts: the blur grows with the square of the
  distance from focus), while cards far behind stay soft.
- **From build 2612100649: no sharp copy in the app at all.** the owner: "I still feel that the card is
  changing sharpness! When its down its sharper and once it settles, it becomes blurry. I want to
  remove that effect." The switch itself was the effect: the 3D text (at the screen's full 3×) and the
  2D copy fading in over it never looked quite the same. Now the card's own text is the only one, so
  it never changes. The tapped or read sentence words are lit on the card itself: its picture is
  drawn again when what's lit changes, and its words' boxes for taps are worked out once it is in
  front (`PearlCard.tsx`; mirrored on `.save-anchor` for the tests). The website keeps its sharp copy.

From build 2612091743 (9 Dec 2026), the owner: choosing a sea "didn't move the card for the first time
until i clicked on another sea".

- **Choosing a sea always brings a new card up.** Today's pearl leads the whole sea and its own topics,
  and the app reopens on the last sea with today's pearl first even when it isn't in it. So with the
  pearl on screen, choosing the whole sea (or the pearl's topic) left the same card there and the
  choice looked lost. Now, when the card on screen would lead the new sea, that sea's next card rises
  instead; the card goes to the back of the order, and Previous brings it back (`setTopic` in
  src/state/store.ts). The website keeps today's pearl in place.

## Fresh cards, the sea explained, an up-to-date walk-through (10 Dec 2026)

- **A new order at every start.** the owner: "Make also the cards shiffle on every start of the app. So
  its always fresh words". The website shuffles once a day; the app shuffles at every start
  (`appSeed` in src/state/store.ts), and opens on today's Pearl of the Day only on its first start of
  the day (`openedToday`, remembered on the phone); later starts open on a fresh card.
- **“What is Durar?” explains the sea**, under the app's icon. The owner: "explain the reason behind
  calling it the sea as pearls are in the sea and design tries show that. Make it professional and
  add the icon". Pearls are found in the sea, so Durar is a sea; the water, the light and the cards'
  slow drift make a word feel found rather than drilled. English and Arabic; the website keeps its text.
- **The walk-through says what the app does now** (the owner: "Update this information"): the sentence's
  words light their partners, the sentence speaker lights each word as it is read, Words to learn,
  sharing or saving the card as an image, a known word surfacing again, and EN | ع.
- **Words to learn follows the menus' language** (the owner: "the switch of the language should switch
  the 'words to learn'"): its button, title, source line and back button; the meanings stay English.

## Word links (9 Dec 2026)

The owner: "I want that when a user tap on a word in the english or the arabic sentence, it highlights the
counter part of the other language."

- **A tap on a word of a card's sentence lights it and its counterpart** in the other language: a soft
  gold band behind the words and gold letters, drawn into the resting card's sharp copy
  (`CrispText.tsx`, `drawCard`'s `links`). Tapping درة in هذه القصيدة درة الديوان lights "is the pearl";
  tapping "collection" lights الديوان with "of the whole collection". A tap on a lit word, or anywhere
  else on the card, puts the light out; a new card starts unlit. A tap on the Arabic headword still
  unthreads it into its letters. The website's card is unchanged.
- **The links** are in `src/data/sentence-links.json` (all 594 sentences, made by hand), which loads
  only in the app (`src/lib/sentenceLinks.ts`). Each sentence is one string: its word counts, Arabic
  then English, then groups of linked words, as word numbers counted from 0 with the words split at
  spaces. `"4/9 0:0 1:1 2:2,3,4 3:5,6,7,8"` is هذه القصيدة درة الديوان. / This poem is the pearl of the
  whole collection.: هذه = This, القصيدة = poem, درة = is the pearl, الديوان. = of the whole
  collection. A word with no counterpart (a few little words such as "is") is left out and lights alone.
- **A new or edited sentence needs its links.** `tests/unit/sentenceLinks.test.ts` fails until it has
  them, and lists the sentence. Link meaning to meaning: an Arabic word with all the English words
  that translate it (its "the", "of", "to" included), one link per Arabic word or phrase. Until a
  sentence's links match its word counts again, the app lights only the tapped word.

## The reading light (9 Dec 2026)

The owner: "when a user decides to read a sentence it highlights which word is being read". In the app,
while a card's sentence plays (its speaker, or Shift+P), the word being read lights in gold with its
English counterpart, as if tapped (Word links above); the light goes out when the sentence ends or is
stopped. The website plays sentences as before.

- **The timings are Polly's.** `npm run voice -- --upload` (the images job in CI) asks Amazon Polly for
  each sentence's word "speech marks" from the same SSML as its audio, and keeps them beside it on
  img.durar.space as `<hash>.words.json`: `{"n": words, "t": [ms each word starts]}`
  (`wordTimes` in shared/audio.ts matches the marks to the words, split at spaces like the card).
  Polly bills them like audio, per character: about $0.54 for the first 594 sentences, agreed by
  The owner (9 Dec 2026); a new or edited sentence costs a fraction of a cent. `--check` fails if any
  sentence lacks them.
- **The app follows the audio's own clock** (`readAlong` in src/lib/voice.ts), so the slow voice
  lights the words slowly too, and sends a `durar:reading` event at each new word;
  src/scene/CrispText.tsx lights it on the card (`readWord` in src/lib/sentenceLinks.ts).
- **Some words have no start of their own.** Polly says a word beginning with the article together
  with the word before it ("kāna l-ghawṣu"), one mark for both, so in the first files only about 1
  sentence in 6 had a start for every word. The app shares the time between the known starts around
  such a word evenly, up to the end of the audio for the last ones (src/lib/readingTimes.ts), so the
  files didn't need making again. One sentence (amir's first) didn't match at all and plays without
  the light.
- A sentence without timings, or edited since its audio was made, plays without the light.
- **The app fetches the timings through iOS, not the page** (`getJson` in src/lib/voice.ts, with
  Capacitor's built-in HTTP). In build 2612092120 the light never came on: the page needs the host's
  CORS header, and CloudFront keeps one copy of each file per edge server whatever the asker's origin,
  so a copy first fetched without an origin (here, by checks of the files on 9 Dec 2026) has no CORS
  header and blocks the page. A native request needs no CORS. The images share this weakness (a fix
  for later: a CloudFront response headers policy that always adds the header).

## Saying the words to learn (9 Dec 2026)

The owner: Words to learn "needs to have a way to pronounce" each word; both a speaker and English letters.
In the app, each word to learn has a speaker beside it (the same voice, read like a headword) and,
under it, how to say it in English letters, in the headwords' style ("qaṣīdah", "al ʿarabiyyah").

- **English letters are worked out, not typed.** `transliterate` in shared/translit.ts turns the
  fully vowelled word into the site's style; it spells all 497 headwords exactly as their own
  `translit` (tests/unit/translit.test.ts), and every word to learn was read through by eye.
- **The audio** is made by `npm run voice -- --upload` like a headword's (`learnJobs` in
  scripts/voice.mjs); a word to learn read the same as a headword shares its file. The first run made
  331 new files, about $0.03 (agreed by the owner, 9 Dec 2026).
- The app gets both with the list: vite.config.ts (`learnWords`) serves `learn.json?app`, each word
  with `tr` and `audio`. A new word to learn needs nothing more: CI makes its audio.

## The save pearl in the card's corner (10 Dec 2026)

The owner, of the row under the card: "Optimize this bar. Move the saving peral inside the card on the top
right." In the app the save pearl sits inside the focused card's top-right corner: a second anchor,
`.corner-anchor` (App.tsx), that src/scene/SaveAnchor.tsx pins to that point every frame and fades with
the card while it moves, like the row. The row keeps both speakers (the sentence's always shown, as it
starts the reading light), Letters, Words to learn and Share, closer together and with no divider,
no wider than the card. The website keeps the pearl in its row.

## One sentence per card (9 Dec 2026)

The owner: "some cards have 2 sentences. i want to only keep one ... the one which already has a sound".
In the app a card shows only its first sentence, the one its speaker reads (`drawCard` in
src/lib/cardTexture.ts tries one sentence before shrinking), and it grows into the room the others
left. The website still shows up to three. Words to learn still lists a word from every sentence.

## The card sits on its controls (10 Dec 2026)

The owner, of the band between the card's buttons and Previous / I know it / Next on an iPhone 17 Pro:
"I dont like this space at all. Remove it". On a tall phone the card is as wide as it can be and
can't grow taller, so it used to sit in the middle of its zone with spare room above and below. In
the app it sits at the foot of the zone (`focus()` in src/scene/layout.ts), its button row just
above the controls; the spare room is above the card, where the pearls behind drift.

**Changed on 11 Dec 2026** (build 2612111540; the owner: "i want it to be in the middle of the screen
exactly"): the card's middle is the screen's middle whenever the card fits between the top controls
and its button row. The note after "I know it" (“Marked known · returns in 3 days”, Undo) covered
the row once it sat low; in the app it now sits just under the row (`--row-bottom`, set by
src/scene/SaveAnchor.tsx), between it and the controls.
