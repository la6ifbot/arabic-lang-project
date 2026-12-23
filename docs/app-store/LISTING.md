# Durar on the App Store: the listing

Everything to fill in in [App Store Connect](https://appstoreconnect.apple.com) for version 1.0, in English
and Arabic, ready to paste (each box has a copy button on GitHub), and the steps in order. Prepared 12 Dec 2026 (the owner: "start with the privacy
file and listing"). Nothing here is secret: the review account's password goes only into App Store
Connect, never into this file.

The screenshots: `scripts/app-store-shots.mjs` photographs eight screens of the app in each language, and
`scripts/app-store-frames.mjs` sets each on Durar's deep sea under a one-line headline
(`app-store-shots/en-store` and `app-store-shots/ar-store`, 1290 × 2796, Apple's 6.9-inch iPhone size). Run
both again after changes to the screens. App Store Connect's slot (December 2026) is *iPhone with Dynamic
Island (medium display)*, which takes 1179 × 2556: the same shape, so the pictures are scaled down to it
(16 Dec 2026, the copies the owner uploaded).

## The steps

1. **Upload a build with the privacy file** (`ios/App/App/PrivacyInfo.xcprivacy`): any TestFlight build from
   after it was merged.
2. App Store Connect → **Apps → Durar · Arabic Words → Distribution → iOS App 1.0** (left column).
3. **Screenshots**: under *iPhone with Dynamic Island (medium display)*, drag in
   `app-store-shots/en-store/1-card.png` to `8-…png` scaled to 1179 × 2556, in order. Leave iPad, Apple Watch
   and iPhone Duo empty (the app is iPhone-only; Apple reuses the iPhone pictures).
4. **Texts** for English (below): promotional text, description, keywords, support URL, marketing URL.
5. **Arabic**: at the top right of the version page, the language menu (*English (U.S.)*) → **Add
   Language → Arabic**. Then the Arabic texts (below) and `app-store-shots/ar-store/1…8`.
6. **Build**: *Add Build*, then choose the newest one.
7. **App Information** (left column): name and subtitle in each language, category, content rights, age
   rating (all below).
8. **Pricing and Availability**: *Free*, all countries and regions **except China mainland**, which needs
   Chinese filings (a security assessment, and one for AI-made content: the voice) that need a company there
   (16 Dec 2026).
9. **App Privacy** (left column): the answers below, and the privacy policy URL.
10. **App Review Information** on the version page: your contact details, the review account (below),
    and the notes.
11. **Digital Services Act** (once, for the EU): App Store Connect → **Business** → *Digital Services Act*
    → **not a trader** (Durar is free, with no ads or sales). A trader must show an address and phone
    number on the EU App Store.
12. **Add for Review**, then **Submit to App Review**. Review usually takes 1–3 days; Apple writes in
    App Store Connect if anything is missing.

## App Information

| Field | English | Arabic |
|---|---|---|
| Name (30) | Durar · Arabic Words | دُرَر · كلمات عربية |
| Subtitle (30) | A beautiful Arabic word a day | كلمة عربية جميلة كل يوم |
| Primary category | Education | |
| Secondary category | Reference | |
| Content rights | *Yes, it contains third-party content, and I have the rights*: the voice is made with Amazon Polly, the fonts are open-licence, the meanings follow published dictionaries (see durar.space/credits) | |
| Age rating | Answer **None / No** to every question: the result is **4+** | |
| Copyright | 2026 Durar | |

## Version 1.0, English

**Promotional text** (170)

```text
Meet beautiful Arabic words, one pearl at a time: hear them read aloud, see their letters, and keep the day's word on your Home Screen.
```

**Description** (4,000)

```text
Durar means "pearls". Each Arabic word in Durar is a pearl that rises from the deep, written with its full vowel marks, with how to say it, what it means, and a sentence that uses it.

• One word at a time. Swipe right for the next word and left to go back, like the pages of an Arabic book.
• Hear it. Every word and sentence is read aloud, and each word lights up as the sentence is read. Hold a speaker to hear it slowly.
• See how it is written. Tap the word to see its letters come apart, and the four shapes of each letter.
• Words to learn. Every sentence gives you an everyday word to learn, with its meaning.
• Tap any word of the sentence, in Arabic or English, to light its partner in the other language.
• Topics. The sea, the sky, flowers and scent, the desert, love and feeling, poetry, and the words English borrowed from Arabic, or let the whole sea shuffle for you.
• Pearl of the Day. A widget for the Home Screen and the Lock Screen with the day's word, and a daily reminder at the time you choose.
• Know a word? Swipe it up and it sinks into the deep. It comes back after a few days, then after longer and longer gaps, so it stays with you.
• Menus in English or Arabic.

Durar is free, with no ads, and needs no account. Sign in only to keep your pearls and your progress on every device. Durar keeps very little about you: durar.space/privacy
```

**Keywords** (100, commas, no spaces after them)

```text
vocabulary,learn,fusha,msa,alphabet,letters,calligraphy,flashcards,daily,pearl,poetry,language
```

| Field | Value |
|---|---|
| Support URL | https://durar.space/support (help, questions and the contact address) |
| Marketing URL | https://durar.space |

## Version 1.0, Arabic

**النص الترويجي**

```text
تعرّف على كلمات عربية جميلة، لؤلؤةً لؤلؤة: استمع إليها، وانظر إلى حروفها، واجعل كلمة اليوم على شاشتك الرئيسية.
```

**الوصف**

```text
«دُرَر» جمع دُرّة، أي اللؤلؤة. كل كلمة عربية في دُرَر لؤلؤة تصعد إليك من الأعماق، مكتوبة بحركاتها كاملةً، مع طريقة نطقها ومعناها وجملة تستعملها.

• كلمة واحدة في كل مرة. اسحب يمينًا للكلمة التالية ويسارًا للعودة، كأنك تقلّب صفحات كتاب عربي.
• استمع إليها. كل كلمة وكل جملة مقروءة بصوت واضح، وتضيء كلمات الجملة واحدةً تلو الأخرى وهي تُقرأ. اضغط مطوّلًا على مكبّر الصوت لتسمعها ببطء.
• انظر كيف تُكتب. اضغط على الكلمة لترى حروفها تنفصل، وأشكال كل حرف الأربعة.
• كلمات لتتعلّمها. كل جملة تمنحك كلمة يومية لتتعلّمها، مع معناها.
• اضغط على أي كلمة في الجملة، بالعربية أو الإنجليزية، لتضيء ما يقابلها في اللغة الأخرى.
• المواضيع. البحر، والسماء، والزهر والعطر، والصحراء، والمشاعر والفضائل، والشعر واللغة، والكلمات التي استعارتها الإنجليزية من العربية، أو اترك البحر كله عشوائيًا.
• دُرّة اليوم. أداة للشاشة الرئيسية وشاشة القفل بكلمة اليوم، وتذكير يومي في الوقت الذي تختاره.
• تعرف الكلمة؟ اسحبها للأعلى فتغوص في الأعماق، ثم تعود بعد أيام قليلة، ثم بعد فترات أطول فأطول، لتبقى معك.
• القوائم بالعربية أو الإنجليزية.

دُرَر مجانية، بلا إعلانات، ولا تحتاج إلى حساب. سجّل الدخول فقط لتحفظ دُرَرك وتقدّمك على كل أجهزتك. لا نحتفظ عنك إلا بالقليل: durar.space/privacy
```

**الكلمات المفتاحية**

```text
مفردات,تعلم العربية,الفصحى,كلمة اليوم,حروف,خط,شعر,لغة,بطاقات,لؤلؤة,عربي
```

Support URL and marketing URL: the same as in English.

## App Privacy

*Data collection*: **Yes, we collect data**. Then exactly these three, each **used for App Functionality**,
**linked to the user**, **not used for tracking**. They are collected only with an account; the app works
without one. The same is declared in `ios/App/App/PrivacyInfo.xcprivacy`.

| Category → type | What it is in Durar |
|---|---|
| Contact Info → **Email Address** | The account's address, and the Pearl of the Day email for those who keep it |
| User Content → **Other User Content** | The words saved to My Pearls |
| Usage Data → **Product Interaction** | Learning progress: which words are known, when each comes back |

Nothing else: no tracking, no ads, no analytics. Sign-in's bot check (Cloudflare Turnstile) gives Durar only a
pass, nothing about the person. **Privacy Policy URL**: https://durar.space/privacy

## App Review Information

**Apple's 2.1 "Information Needed" (18 Dec 2026).** The first review asked for a screen recording on a real
iPhone (from launching the app: sign-up, sign-in, account deletion) and seven answers, both in a reply and in
*Notes* for later submissions. This text (2,882 of 4,000 characters) is the reply and now the **Notes**; the
recording is attached to the reply:

```text
Hello, and thank you for reviewing Durar. Here is the information you asked for. The screen recording, made on an iPhone with the latest iOS, is attached.

1. Screen recording: attached. It starts by opening the app and shows the word cards, the audio, the letters window, Words to learn, topics and the daily reminder. Then it creates an account, confirms the email, signs in, saves a word, and deletes the account (account menu > "Delete my account…").

2. Purpose and audience: Durar helps people learn and enjoy Arabic vocabulary, one word at a time. It is for teenagers and adults learning Arabic (beginner to intermediate), people of Arab heritage, and anyone who loves the language. Many Arabic apps are drill-heavy; Durar shows one beautiful word at a time, with its full vowel marks, its pronunciation (audio and transliteration), its meaning, an example sentence with a translation, and how its letters join. Words the user knows come back after growing gaps (spaced repetition), so they are remembered.

3. Instructions: No account is needed; everything works from the first launch. Swipe left or right (or Previous / Next) to turn cards; swipe up or tap "I know it" when you know a word. Tap a speaker to hear the word or the sentence (hold it to hear it slowly). Tap the big Arabic word to see its letters. Tap a word of the sentence to light its translation. "Words to learn" gives an everyday word from the sentence. The menu at the top chooses a topic. The "?" menu sets a daily reminder and explains the Home Screen widget. EN | ع switches the menus to Arabic. An account is optional and keeps saved words and progress across devices: Sign in > Create an account. The demo account in Sign-In Information is ready to use. To delete an account: account menu (the round button at the top) > "Delete my account…" > confirm.

4. External services: Supabase (sign-in, and the database for accounts, saved words and progress); Cloudflare Turnstile (bot check on sign-up and sign-in); Vercel (hosts durar.space and its small server functions); Amazon S3 and CloudFront (serve the audio and images); Amazon SES (account emails and the optional Pearl of the Day email). The voice recordings were made in advance with Amazon Polly (text-to-speech) and are played as audio files. The app has no AI features while it runs, and no analytics, ads or tracking.

5. Regions: The app works the same in every region where it is offered. It is not offered in China mainland.

6. Durar is not in a regulated industry. Third-party material: the fonts are under the SIL Open Font License; the voice is made with Amazon Polly, whose terms allow its use in apps; the meanings follow published dictionaries (Hans Wehr, Lane's Lexicon, Lisan al-Arab, al-Mu'jam al-Wasit). Credits: https://durar.space/credits

7. In-App Purchase: none. Durar is free, with no purchases, subscriptions or ads.
```

The first notes, kept for reference:

**Sign-in required**: everything works without an account, but tick the box anyway: it is the only way to
open the *Sign-In Information* fields. The notes say an account is optional. Give a review account, so the
reviewer can try My Pearls without waiting for a confirmation email:

1. On durar.space, **Sign in → Create an account** with an address you can read (for example your own
   address with `+review` before the `@`), and confirm it from the email.
2. Put that address and its password in *Sign-In Information*. Not in this repository.

**Notes** (paste):

```text
Durar works without an account: every word, its audio, its letters, the topics, the Home Screen widget and the daily reminder. An account only keeps saved words (the small pearl on a card) and progress across devices; the demo account above is already confirmed. To try: swipe right or left to turn cards, swipe up when you know a word. Tap a speaker to hear the word or the sentence (hold it to hear it slowly). Tap the big Arabic word to see its letters. Tap a word of the sentence to light its translation. The "?" menu has the daily reminder and shows how to add the widget ("Durar" in the widget gallery). EN | ع at the top switches the menus to Arabic.
```
