# Phase 6 plan: Subscription and growth

Status: approved 1 January 2027 with all eight recommendations. Parts 6a and 6b are built; sections 12 and 13 list what changed.

From the brief: "RevenueCat, paywall, trial, webhook, `access_grants`, signed URLs, server-side free limits, share-link web previews, attribution, share cards."
Done when: "A sandbox purchase unlocks paid content; a share link opens the web preview and records its source on install."

This is the first phase that cannot be finished from this side alone. It needs store accounts, a custom build on real phones, and the legal check. Section 9 lists what must exist before each part can start.

## 1. Where Phases 1 to 5 stand

All five are built and in pull requests 1 to 5. None is done by the brief's measure.

- Sankofa's database has the full schema and no content.
- There is no R2 bucket, so no real media has been loaded.
- Nothing has been checked on an iPhone or an Android phone.
- Sign-in by email code has not run end to end. It needs the Supabase email template change.
- The legal check of the under-13 approach has not happened. The brief wants it before this phase.

## 2. Two parts, two pull requests

I recommend splitting the phase. Each part can be checked on its own.

- **6a. Access:** subscriptions, the paywall, free limits, and locking paid content on the server.
- **6b. Growth:** share pages, attribution, share cards, and the conversion numbers.

## 3. Part 6a: Access

### What a free reader gets (from the brief, unchanged)

| | Free | Subscriber |
| --- | --- | --- |
| Today | All five cards | All five cards |
| Stories | The first story of every collection, and the story of the day | Everything |
| Shorts | 3 a day | Unlimited |
| Proverbs and phrases | Today's only | Full archive, phrases with audio |
| Great Africans | Today's only | Full library |
| Save and share | Yes | Yes |

### The server decides

- **One question, one place.** A database function answers "may this reader open this item?" from `access_grants`, the free rules above and today's schedule. Every lock uses it.
- **Paid story text** is withheld by the database itself. A free reader's request for a paid story returns the title and summary, and no text.
- **Paid media** (Shorts, phrase audio) sits behind a small Cloudflare Worker on the media domain. The Worker asks the database the same question before it serves a file. The brief's "signed URLs" do not work on an R2 custom domain, so the Worker does that job.
- **Shorts, 3 a day,** are counted in the database when a Short starts, by the reader's own calendar day.
- **The app never decides access.** It shows what the server returns, and the paywall when the server says no.

### Subscriptions

- **RevenueCat** (`react-native-purchases`; version named after checking its current docs). Two products: monthly, and annual with a 7-day free trial. Prices and product ids are config values.
- **Webhook.** A Supabase edge function receives RevenueCat's events, checks `REVENUECAT_WEBHOOK_SECRET`, writes `subscriptions`, and keeps `access_grants` in step. Purchase, renewal, cancellation, expiry, refund and billing trouble are each handled.
- **Paywall.** Shown when a locked item is opened, and from Profile. It states the price, the trial, when it renews and how to cancel, in plain words. No countdowns, no pressure.
- **An account is needed to subscribe or restore**, as the brief says. Subscribing asks a signed-out reader to sign in first.
- **Apple and Google sign-in** are added beside email codes, now that a custom build exists.
- **Restore purchases** and **Manage subscription** in Profile.

### Builds

- RevenueCat needs native code, so the app leaves Expo Go here. From this phase it runs as an EAS development build.
- That needs a permanent **bundle identifier and package name** (see decision 7).

## 4. Part 6b: Growth

- **Share pages.** A small Next.js site on Vercel at `EXPO_PUBLIC_SHARE_BASE_URL`. Every story, Short, proverb and Great African has a permanent page with a preview, the sources, and an "Open in app" or "Get the app" button. A paid story shows its opening only.
- **Open in app.** Links open the app directly when it is installed (universal links on iOS, app links on Android).
- **Attribution.** Every link carries a source (`sahara-web`, `sahara-youtube`, ...). The source is recorded once, against the reader's account, on first open, and again on subscription. See decision 5 for what is and is not possible at install.
- **Share cards.** Sharing a proverb, a quote or a phrase produces an image with the app name small at the bottom, in sizes for Instagram, WhatsApp and X. Made on the phone; nothing is uploaded.
- **Conversion numbers.** Link opened, app installed, first story read, day-7 return, trial started, subscribed. Kept in our own database. No third-party analytics.
- **Kid-safe mode:** none of the above tracking runs. Share pages work for everyone because they collect nothing.

## 5. The hard question: who is a free reader?

The brief asks for three things that pull against each other:

1. No account needed to read or watch.
2. Free limits counted on the server, so reinstalling does not reset them.
3. No identifier for a child.

The server cannot count for someone it cannot tell apart. So:

- **13 and over, not signed in:** I recommend a hidden session, created after the age screen. It holds no email and no name, only a random id. It lets the server count Shorts and record attribution. Reinstalling does reset it, because nothing ties it to the phone. A reader who wants unlimited free Shorts could reinstall daily; I recommend accepting that rather than fingerprinting phones.
- **Under 13:** no session, as now. Limits are kept by the app on the phone. Someone determined could get round them on that one phone. That is the cost of holding no identifier for a child, and I recommend paying it.
- **Signed in:** counted against the account. Reinstalling changes nothing.

This is the main thing for the legal check to confirm.

## 6. Schema changes

**Risk: high. This is the first migration that takes access away.** Until now every published item was readable by everyone. A mistake here either gives paid content away or locks everyone out of free content.

| Change | Risk |
| --- | --- |
| Story text readable only when the reader has access | High. Changes an existing rule. |
| Shorts and phrase lists stop handing out media to readers without access | High. Changes existing views. |
| The access function, and the Shorts counter | Medium. New. |
| A table of conversion events, written by the reader, readable only by the owner | Medium. New personal data. |
| Webhook writes to `subscriptions` and `access_grants` | Low. Tables exist, unused. |

How the risk is handled:

- A test for every cell of the free and paid table, for each kind of reader: no session, hidden session, signed in free, on trial, subscribed, expired, refunded.
- The migration is rehearsed on a copy first, then applied. The real database holds no content and no readers yet, which is the safest moment to do this.
- The Worker is built to fail closed for paid files and never to block `public/` files.

## 7. Left out on purpose

- **Purchases in kid-safe mode,** until the legal check (decision 3).
- **Promo codes, gift subscriptions, family plans, price experiments.**
- **A web checkout.** Store purchases only.
- **Crash reporting and the analytics dashboard.** Phase 7.
- **Privacy policy and terms text.** Phase 7, but the paywall needs links to them before any store review.

## 8. How it will be checked

- **Tests** for every access rule (section 6), the Shorts counter across midnight and time zones, and each webhook event, including repeats and events out of order.
- **Webhook:** real RevenueCat test events sent to the deployed function.
- **Browser, two readers:** a free reader meets the paywall at the right places and cannot fetch paid text or media by asking the server directly; a reader with a grant gets everything.
- **Share pages:** each kind of page renders, previews correctly when pasted into WhatsApp, X and Facebook's link checkers, and carries its source.
- **Only you can do:** the sandbox purchase on a real iPhone and Android phone, which is the phase's own measure; install attribution from a real link; Apple and Google sign-in.

## 9. What must exist before each part

| Needed | For | Who |
| --- | --- | --- |
| Legal check of the under-13 approach and section 5 | All of 6a | You |
| Apple Developer and Google Play accounts, under Prime Sphere | Builds, purchases, Apple and Google sign-in | You |
| RevenueCat account, products created in both stores | Purchases | You, with my steps |
| R2 bucket, the media domain, and a Cloudflare login for the Worker | Locking media | You |
| A domain for share links | 6b | You |
| Bundle identifier and package name | The first build | Decision 7 |
| Confirmed prices | The paywall | Decision 6 |
| Pull requests 1 to 5 merged | A clean base | You |

What I can build and test before those arrive: the access rules, the counter, the webhook, the paywall screens, the share site and the share cards. What I cannot: a real purchase, store sign-in, the media lock, install attribution.

## 10. Decisions for you

Each has my recommendation first.

1. **Split into 6a and 6b?** I recommend yes, access first.
2. **A hidden session for readers aged 13 and over who have not signed in?** I recommend yes, subject to the legal check. Without it, free limits for them can only be kept on the phone.
3. **Can a child's phone be subscribed?** I recommend not in this phase. A parent subscribes on their own phone; kid-safe mode stays on the free tier until the legal check says how a parent may unlock it. The brief's parental gate is built then.
4. **What does a free reader see of a locked story?** I recommend the title, summary and first paragraph, then the paywall. The alternative is the paywall alone.
5. **Attribution at install.** On Android the Play Store passes the link's source to the app, so it can be recorded exactly. On iPhone Apple passes nothing; only a third-party tracking service can match an install to a link. I recommend no third-party tracker: record the source exactly on Android and whenever a link opens an installed app, and read iPhone installs per campaign from Apple's own totals. The alternative adds a tracking service for readers aged 13 and over.
6. **Prices.** I recommend the brief's: $4.99 a month, $39.99 a year with a 7-day trial on the annual plan.
7. **Bundle identifier.** I recommend `com.primesphere.sankofa` for both stores. It is permanent once published. The name check on "Sankofa" is still open, so say if you want it to wait or to use a neutral identifier.
8. **Three free Shorts a day: which three?** I recommend any three the reader chooses, counted when each starts, resetting at their own midnight.

## 11. One new setting name

The brief says the environment names are exact and not to be added to. The Worker needs to know where the database is; it can use the existing public names (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) and needs no secret. So **no new names are needed**. If that turns out wrong during the build, I will stop and ask before adding one.

## 12. Part 6a: what changed during the build

- **Shorts files are not locked per reader.** The three-a-day limit is counted by the server for any reader with a session and by the phone in kid-safe mode, and the app will not play a fourth. But the video files stay fetchable by someone who goes round the app, because refusing them would need an identifier for every reader, children included. Story text, proverbs, phrases and Great Africans are locked by the database itself.
- **Locked proverbs, phrases and Great Africans are not listed at all** for a free reader. The library shows the free ones and a card saying the rest comes with a subscription. (Stories are listed with a lock mark, and open to a preview.)
- **"Today's" means yesterday to tomorrow** by the server's clock, so a reader in any time zone has their day's picks free. A free reader can therefore open up to three days of proverbs and phrases at once.
- **The media lock (the Worker) is not built.** It needs the R2 bucket. Until then nothing is stored under `paid/` in a real bucket anyway.
- **Apple and Google sign-in are not built.** They need the store accounts and cannot be tried without them. Email codes remain the way to sign in.
- **No purchase has been made.** The purchase code is written against RevenueCat's current library (12.5.2) and compiles, but the store cannot be reached from a browser or Expo Go, so it has never run.
- **The hidden session has not run against the real project.** It needs "Allow anonymous sign-ins" switched on. Until then the app counts on the phone, which is what the browser check exercised.
- **The webhook is deployed** to Sankofa's project and refuses everything until its secret is set.
- **Restoring a purchase under another account** moves the subscription to that account.
- **The static web demo shows everything**, as if subscribed.
- A Phase 5 test file had a type error that hid type-check results for the other packages. Fixed; all three packages now check clean.

## 13. Part 6b: what was built, and what changed

Built: the share site, link sources, attribution, conversion events and the report, share cards, and the settings that let links open the app.

- **Facts and phrases also have share pages,** because the app already shares links to them.
- **Share pictures on the web build are not made.** The phone apps make them; the browser version shares words and a link. Making the picture file has not run on a phone yet.
- **Store buttons say "coming soon"** until the store listings exist. The store details go in `apps/sankofa-share/site.ts`.
- **Links opening the app directly** is configured but cannot work until the Apple team id and Android signing fingerprint exist. Until then a link opens the share page, which has an "Open in the app" button.
- **Install attribution has not been seen working.** It needs a real install from Google Play. Link-opened-the-app attribution was checked in a browser.
- **iPhone installs are not attributed per reader** (decision 5). A reader who installs on iPhone and later taps a link is attributed then.
- **"Installs" in the report means readers aged 13 and over who opened the app** with a session. Kid-safe readers are never counted, and readers are not counted at all while anonymous sign-ins are switched off.
- **Day-7 return** means the reader opened the app on any day seven or more days after their first.
- **The share site is not deployed.** It needs a Vercel project and the domain.
- **Link previews were not tried in WhatsApp, X or Facebook's checkers,** which need the deployed site. The preview tags and picture were checked directly.
