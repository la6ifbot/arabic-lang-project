import { accountsMode } from '../account/backend';
import { downloadMyData, useAccount, useDataExport } from '../account/store';
import { deepEnabled } from '../lib/flags';
import { linkHandler } from '../lib/router';
import { PageShell } from './PageShell';

const REGION = import.meta.env.VITE_DATA_REGION;
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL;

/** Plain-language privacy notice, short on purpose; the services and the exact lists are in a closed "More detail". */
export default function PrivacyPage() {
  const signedIn = useAccount((s) => s.status === 'signed-in');

  return (
    <PageShell>
      <h1 className="page-title">Privacy</h1>
      <div className="prose">
        <p className="prose-lead">
          You can use Durar without an account. Browsing, searching and swiping don’t send anything about you to us. An
          account is only needed to keep pearls and carry your progress between devices, and then we store as little as
          we can.
        </p>

        <h2>What we keep if you make an account</h2>
        <ul>
          <li>
            <strong>Your email address</strong>, to sign you in and to send you the Pearl of the Day, unless you switch it off.
          </li>
          <li>
            <strong>Your password</strong>, scrambled so that nobody can read it, not even us. With Google, we keep no
            password.
          </li>
          <li>
            <strong>The words you save</strong>, and <strong>your progress</strong>: which words you know and when they come
            back.
          </li>
        </ul>
        <p>
          We use this only to let you sign in, show your pearls on any device and send the daily email. We don’t sell it,
          and never use it for ads or tracking. Without an account, your progress stays on your device and is never sent to
          us.
        </p>

        <h2>If you get the Pearl of the Day by email</h2>
        <p>
          We keep your address and send you one word a day. We don’t track whether you open it or what you tap. Stop any time
          with the link at the bottom of each email, or in the account menu.
        </p>

        <h2 id="reports">If you report a mistake on a card</h2>
        <p>
          In the iPhone app, the flag on a card sends us <strong>which card it is</strong>, the kind of mistake you chose and{' '}
          <strong>what you write</strong>, if anything. Not your name, email address or account. We read the reports only to
          correct the cards.
        </p>

        <h2 id="iphone-app">In the iPhone app</h2>
        <p data-testid="privacy-app">
          The daily reminder, the widget and your daily goal work on your phone alone and send nothing. The app saves a picture to your Photos
          only when you ask, and can’t see your other photos. It has no ads, no analytics and no tracking, and it doesn’t use
          your location, contacts or camera.
        </p>

        {deepEnabled ? (
          <>
            <h2 id="the-deep">The Deep, if you join it</h2>
            <p>
              The Deep is a leaderboard. Nobody is on it unless they choose to join, and you can leave at any time.
            </p>
            <ul data-testid="privacy-deep">
              <li>
                We store <strong>the name you choose</strong> (or the one we pick for you), when you joined and when you last
                changed it.
              </li>
              <li>
                <strong>Everyone can see that name with your rank and your depth</strong>: how many of your words are in the
                deep and how deep they’ve sunk. Never your email, your words or anything else.
              </li>
              <li>
                Your depth comes from your progress, counted by our server. It keeps a running total of your depth and of the
                depth you gained this week, and, to stop abuse, a count of your swipes in the last minute and day.
              </li>
              <li>
                Leave on The Deep’s page and your name disappears from both boards at once. Deleting your account removes it too.
              </li>
              <li>There are no notifications, emails or badges about your rank. The page isn’t shown in search engines.</li>
            </ul>
          </>
        ) : null}

        <h2>Cookies</h2>
        <p>
          Durar sets no cookies and uses no analytics. Your browser only remembers what Durar needs to work, such as keeping you signed in and
          which tips you’ve already seen.
        </p>

        <h2 id="retention">How long we keep things</h2>
        <p>
          Your account, saved words and progress: until you delete them. Reports about cards: one year in our database. Email
          sign-ups that are never confirmed: 7 days. Deleting your account removes your data at once; encrypted backup copies are gone
          within a year.
        </p>

        <h2>Deleting your data</h2>
        <p>
          Open the account menu (the pearl in the top-left corner) and choose <strong>Delete my account</strong>. Your
          account, every saved word, your progress, your name on The Deep and any email subscription for your address are
          removed at once,
          permanently. Signing
          out removes the session from this browser. To stop the daily email without an account, use the unsubscribe link in
          any of them.
        </p>
        {accountsMode !== 'off' && signedIn && (
          <p>
            <button type="button" className="link-btn" onClick={() => useAccount.setState({ confirmDelete: true })}>
              Delete my account now
            </button>
          </p>
        )}

        <h2 id="your-data">A copy of your data</h2>
        <p>
          Signed in, choose <strong>Download my data</strong> in the account menu or below. You get a file with your
          account’s email address and creation date, your saved pearls, your progress, your email subscription, and your name
          and depth on The Deep if you joined. Only you
          can download your own.
        </p>
        {accountsMode !== 'off' && signedIn && <DownloadMyData />}

        {CONTACT && (
          <>
            <h2>Questions</h2>
            <p>
              Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a> about anything on this page, including a copy of your data.
              For help with Durar itself, see{' '}
              <a href="/support" onClick={linkHandler('/support')}>
                Help &amp; support
              </a>
              .
            </p>
          </>
        )}
        {/* Closed by default (the owner, 23 Dec 2026: the technical details about the tools are too much here), but
            kept: people have a right to know who handles their data. */}
        <details className="prose-more" data-testid="privacy-details">
          <summary>More detail: the services we use and exactly what is stored</summary>

          <h2 id="services">Services that handle data</h2>
          <p>Durar uses a few services to run. Each one sees only what it needs for its job:</p>
          <ul data-testid="privacy-services">
            <li>
              <strong>Vercel</strong> (our host) serves the website and runs our small server functions, in Frankfurt
              (Germany, EU): subscribing, confirming, unsubscribing, the daily email and the health check. Like any web
              server it sees your IP address and browser with each request, in short-lived logs.
            </li>
            <li>
              <strong>Supabase</strong> (our database and sign-in) keeps accounts, saved words, progress and the email
              list{REGION ? <>, on servers in <strong>{REGION}</strong></> : null}.
            </li>
            <li>
              <strong>Amazon Web Services</strong>, in our own account: <strong>Amazon SES</strong> sends our emails from its
              Frankfurt region, so it handles your address and each email it delivers. <strong>Amazon S3</strong> and{' '}
              <strong>CloudFront</strong> store and serve the pictures from <strong>img.durar.space</strong>, with access
              logs switched off. Our encrypted backups are kept in a separate, private S3 store in Frankfurt.
            </li>
            <li>
              <strong>Cloudflare Turnstile</strong> checks that the subscribe, sign-up, sign-in and password-reset forms are
              used by a person and not a bot. It looks at your browser and IP address when you use those forms.
            </li>
            <li>
              <strong>Namecheap</strong> registers our domain and forwards email sent to our address to our mailbox, which{' '}
              <strong>Google</strong> (Gmail) hosts. If you write to us, those two handle your message. Reports about cards reach us in that mailbox
              and in a private <strong>Google Sheet</strong>.
            </li>
            <li>
              <strong>Google</strong> handles your sign-in only if you choose “Continue with Google”: it tells us your email
              address and that you signed in.
            </li>
            <li>
              <strong>GitHub</strong> holds the site’s code and runs our nightly backup: it copies the database, encrypts the
              copy, and stores it in our private storage in Frankfurt. Only the encrypted copy is kept, for up to a year.
            </li>
            <li>
              <strong>UptimeRobot</strong> visits a few of our public pages every few minutes and tells us if the site is down.
              It never sees anything about you.
            </li>
          </ul>
          <p>We don’t sell or share data with anyone else. Fonts are served from our own site, not from Google.</p>

          <h2>Exactly what is stored</h2>
          <ul>
            <li>
              <strong>Saved words</strong>: the word and when you saved it.
            </li>
            <li>
              <strong>Progress</strong>, for each word you’ve marked “I know it”: which of the five boxes it’s in, when it’s
              due back, when you last reviewed it, how many times you’ve seen it and how many times it slipped back. Turning
              to the next or previous card isn’t recorded. Progress made without an account is added to your account when you
              sign in, and removed from the browser. <strong>Reset my progress…</strong> in the account menu clears it
              everywhere.
            </li>
            <li>
              <strong>The daily email</strong>: your address, whether you’ve confirmed it, the dates you subscribed, confirmed
              or unsubscribed, and which day’s email was sent to you, so nobody gets the same day twice. With an account, it
              may add one word from your progress that’s due again. There are no tracking pixels or redirected links. If an
              address bounces or its owner reports the email as spam, we stop sending to it.
            </li>
            <li>
              <strong>Reports about cards</strong>: the card, the kind of mistake, your note, the time, and whether the app was
              in English or Arabic.
            </li>
            <li>
              <strong>Google sign-in</strong>: Google tells us your email address and that you signed in. We don’t load your
              profile photo.
            </li>
            <li>
              <strong>On your device</strong>: your session, a word you tapped Save on while signed out (until you sign in),
              your progress without an account, how deep the sea was on your last visit, the tips and introductions you’ve
              seen, and in the app also its language and the reminder’s time. All of it is needed for features you use, so
              there’s no cookie banner. Deleting the app removes what it kept.
            </li>
          </ul>
          {!deepEnabled && (
            <p id="the-deep" data-testid="privacy-deep">
              <strong>The Deep</strong>, our leaderboard, is paused. Nothing from it is shown to anyone, and you can’t join it
              right now. If you chose a name for it before, we keep that name as it is: it’s in your{' '}
              <strong>Download my data</strong> file, and deleting your account removes it.
            </p>
          )}

          <h2>Exactly how long</h2>
          <ul>
            <li>Which day’s email was sent to whom: 60 days.</li>
            <li>
              A scrambled (hashed) form of your IP address, to stop abuse: 1 day for the email sign-up form, 1 hour for a report
              about a card.
            </li>
            <li>Our error log, which notes which part of the site failed and how, never who it was for: 30 days.</li>
            <li>Encrypted backups: the last 30 nightly copies and 12 monthly copies.</li>
          </ul>
        </details>

        <p>
          Who made the pictures and fonts we use, and their licences, is on the{' '}
          <a href="/credits" onClick={linkHandler('/credits')}>
            Credits
          </a>{' '}
          page.
        </p>
      </div>
    </PageShell>
  );
}

function DownloadMyData() {
  const { state, message } = useDataExport();
  return (
    <>
      <p>
        <button type="button" className="link-btn" onClick={() => void downloadMyData()} disabled={state === 'working'} data-testid="privacy-download">
          Download my data
        </button>
      </p>
      {state !== 'idle' && (
        <p data-testid="privacy-download-status">
          {message}
        </p>
      )}
    </>
  );
}
