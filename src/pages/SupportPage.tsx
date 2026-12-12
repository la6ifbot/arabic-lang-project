import { linkHandler } from '../lib/router';
import { PageShell } from './PageShell';

const CONTACT = import.meta.env.VITE_CONTACT_EMAIL;

/**
 * Help & support (/support): how to use Durar, the iPhone app's own features, answers to the usual
 * questions, and how to reach us. The App Store's support link (docs/app-store/LISTING.md, 12 Dec 2026).
 */
export default function SupportPage() {
  return (
    <PageShell>
      <h1 className="page-title">Help &amp; support</h1>
      <div className="prose">
        <p className="prose-lead">
          Durar shows one beautiful Arabic word at a time, as a pearl in the sea: its full vowel marks, how to say it, what it
          means and a sentence that uses it. Here is how it works, and how to reach us.
        </p>

        <h2 id="how">How it works</h2>
        <ul>
          <li>
            <strong>Swipe right</strong> for the next word and <strong>left</strong> to go back, like the pages of an Arabic
            book. The Previous and Next buttons do the same.
          </li>
          <li>
            <strong>Swipe up</strong>, or tap <strong>I know it</strong>, when you know a word: it sinks into the deep and comes
            back after a few days, then after longer and longer gaps.
          </li>
          <li>
            <strong>Tap a speaker</strong> to hear the word or its sentence.
          </li>
          <li>
            <strong>Tap the big Arabic word</strong> to see its letters come apart, and tap a letter for its four shapes.
          </li>
          <li>
            <strong>Choose a topic</strong> from the menu at the top: the sea, the sky, flowers, the desert, feelings, poetry,
            or the words English borrowed from Arabic.
          </li>
          <li>
            <strong>Search</strong> in Arabic, in English or by how a word sounds.
          </li>
        </ul>

        <h2 id="iphone-app">In the iPhone app</h2>
        <ul>
          <li>
            <strong>Hold a speaker</strong> to hear the word or the sentence slowly. As a sentence is read, each word lights
            up; tap any word of it to light its partner in the other language.
          </li>
          <li>
            <strong>The widget</strong>: press and hold an empty spot on the Home Screen, tap <em>Edit</em> and then{' '}
            <em>Add Widget</em>, search for Durar and choose a size. It shows the Pearl of the Day, and a tap opens it.
          </li>
          <li>
            <strong>The daily reminder</strong>: in the <em>?</em> menu, turn on <em>Daily reminder</em> and choose the time.
          </li>
          <li>
            <strong>Save a card as a picture</strong>: the share button under the card, then <em>Save image</em>.
          </li>
          <li>
            <strong>Menus in Arabic</strong>: the <em>EN | ع</em> switch at the top.
          </li>
          <li>
            In the letters window, the word in different calligraphy styles, and <em>Build the word</em>: put its letters in order
            to open the shell and find its pearl.
          </li>
        </ul>

        <h2 id="questions">Questions</h2>
        <h3>Do I need an account?</h3>
        <p>
          No. Everything works without one. An account only keeps the words you save (the small pearl on a card) and your
          progress on every device.
        </p>
        <h3>The confirmation email didn’t arrive</h3>
        <p>
          Look in your spam or promotions folder. In the sign-in window you can ask for the link again.
        </p>
        <h3>I forgot my password</h3>
        <p>
          In the sign-in window, tap <em>Forgot your password?</em>. The link we email you opens durar.space, where you choose a
          new one; then sign in again (in the app too).
        </p>
        <h3>The daily reminder doesn’t come</h3>
        <p>
          Check that notifications are allowed for Durar in the iPhone’s Settings, under <em>Notifications</em>, and that a
          Focus mode isn’t holding them back. The app prepares the next 30 days each time it opens, so open it now and then.
        </p>
        <h3>I can’t find the widget</h3>
        <p>Open the app once after installing or updating it, then look again. The widget needs iOS 17 or later.</p>
        <h3>There’s no sound</h3>
        <p>Turn the volume up. The recordings need an internet connection.</p>
        <h3>How do I delete my account?</h3>
        <p>
          Open the account menu (the round button with your initial) and choose <em>Delete my account</em>. Everything is
          removed at once. More on what we keep is on the{' '}
          <a href="/privacy" onClick={linkHandler('/privacy')}>
            Privacy
          </a>{' '}
          page.
        </p>

        <h2 id="contact">Contact</h2>
        {CONTACT ? (
          <p data-testid="support-contact">
            Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a> with a question, a problem or an idea. A person reads every
            message and answers within a few days.
          </p>
        ) : (
          <p data-testid="support-contact">Contact details will be here soon.</p>
        )}
        <p>
          Who made the pictures, the voice and the fonts:{' '}
          <a href="/credits" onClick={linkHandler('/credits')}>
            Credits
          </a>
          .
        </p>
      </div>
    </PageShell>
  );
}
