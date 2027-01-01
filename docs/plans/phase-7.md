# Phase 7 plan: Launch

Status: approved 1 January 2027. Part 7a is built; section 9 lists what changed. Parts 7b and 7c need the accounts, legal text and content.

From the brief: "Store listings, icons, privacy and terms, crash reporting, analytics funnel, accessibility and speed pass, TestFlight and Play internal testing."

Done when: "Both builds are with testers, with no placeholders and three months of content loaded."

## 1. Where things stand

Phases 1 to 6 are built and in pull requests 1 to 7, none merged yet. Everything so far was checked in a browser and with tests. **Nothing has run on a phone.** Phase 7 is where that has to change, and it cannot be finished from here: most of what remains needs accounts, a phone, real content and legal text.

Carried over from Phase 6, still open:

| Open item | Waiting for |
| --- | --- |
| A real sandbox purchase (Phase 6's own measure) | Store accounts, RevenueCat, a build on a phone |
| An install recorded from a real share link | The app on Google Play |
| The media lock (a Worker in front of paid files) | The R2 bucket and a Cloudflare login |
| Apple and Google sign-in | The store accounts |
| The hidden session on the real project | "Allow anonymous sign-ins" switched on |
| The share site deployed | A Vercel project and the domain |
| The parental gate for purchases in kid-safe mode | The legal check |

## 2. Three parts

I recommend three parts, each its own pull request, in this order. Part 7a needs nothing from you and can start on approval.

### Part 7a: Make the app ready (I can do all of this)

- **Crash reporting.** See decision 1.
- **The analytics funnel.** The numbers already exist in the database (Phase 6b). This adds a small script, `npm run growth:report`, that prints the funnel per source and campaign, and a weekly totals view. No dashboard product.
- **Accessibility pass.** Every button and card has a spoken label and role; text follows the phone's text size setting up to a sensible limit; colour contrast is checked against the two themes; the Shorts player can be fully used with a screen reader; captions stay on by default. Checked with an automated audit in the browser, then by hand with VoiceOver and TalkBack (yours to do, with my checklist).
- **Speed pass.** Measure first, then fix what is slow: time to first Today card, time to first Short frame, story open time, and the app's download size. Targets are in section 5.
- **No placeholders.** Remove the placeholder screen and any "coming" rows; a check that fails the build if a placeholder word or test item is left in the app or the content.
- **Privacy and terms in the app.** Profile links to both; the paywall links to both (the stores require it); an in-app "delete my account" already exists.
- **An error screen.** If a screen crashes, the reader sees a plain message and a way back, not a white screen.
- **Icons and splash screen** wired for both stores. The art itself is yours (section 6).
- **Store builds.** EAS production profiles, version numbers, and the privacy answers each store asks for, written out from what the app really does.
- **Apple and Google sign-in,** built and ready, switched on when the accounts exist.

### Part 7b: Store and legal (needs you)

- **Store listings.** I draft the name, subtitle, description, keywords and age rating answers for both stores. You supply screenshots from a real phone, or I make them from the app once real content is loaded.
- **Privacy policy and terms.** I draft both from what the app actually collects, including the section on children under 13. **A lawyer must review them.** They are published on the share site's domain.
- **Apple's privacy labels and Google's data safety form,** filled from the same facts.
- **RevenueCat, products and the webhook secret,** then the sandbox purchase on both phones.
- **The media lock,** once the bucket exists.

### Part 7c: Content and testers (needs you)

- **Three months of content loaded:** 60 stories, 30 Shorts, 90 proverbs, 90 phrases, 30 Great Africans, 90 facts, and a schedule for 90 days. `content:check` already reports what is missing; I add a single "launch readiness" report that says yes or no against these numbers.
- **TestFlight and Play internal testing.** Builds uploaded, testers invited.
- **A test script for testers:** what to try, and where to report.

## 3. Schema changes

**Risk: low.** One small migration: a weekly totals view for the funnel, readable only by the service role. No table, rule or existing view changes. If crash reporting is kept in our own database (decision 1, option B), one more table that anyone can write one row to and nobody can read; that is medium risk and I would rate-limit it.

## 4. Left out on purpose

- **Push notifications from a server.** The daily reminder stays a local one.
- **A web dashboard for the numbers.** A script and a view are enough for launch.
- **More languages for the interface.** English at launch, per the brief.
- **Price experiments, promo codes, family plans.**
- **Public release.** This phase ends with testers, not the public.

## 5. How it will be checked

- **Speed targets** on a mid-range Android phone: first Today card in under 2 seconds on a warm start; first Short frame in under 1.5 seconds on wifi; a cached story opens in under half a second; download size under 40 MB. I measure in the browser and from the build's size report; the phone numbers are yours to confirm.
- **Accessibility:** an automated audit with no serious findings on every screen, plus the VoiceOver and TalkBack checklist.
- **No placeholders:** the new check passes on the app and on the loaded content.
- **Crash reporting:** a deliberate test crash arrives, with no reader identity attached, and nothing is sent in kid-safe mode.
- **Only you can do:** everything on a real phone, the store uploads, and the purchases.

## 6. What must exist, and who brings it

| Needed | For | Who |
| --- | --- | --- |
| Pull requests 1 to 7 merged | A clean base | You |
| Apple Developer and Google Play accounts under Prime Sphere | Builds, testers, sign-in, purchases | You |
| The name check on "Sankofa" (stores, trademark, domain, handles) | The listing | You |
| The legal check: under-13 approach, hidden session, privacy policy, terms | Publishing the legal text | You |
| Final icon and splash art | The builds | You (I wire them) |
| The launch content | "Three months loaded" | You and the content team |
| The R2 bucket, the media domain, a Cloudflare login | Real media, the media lock | You |
| The share-link domain and a Vercel project | The share site and the legal pages | You |
| Two test phones, one iPhone and one Android | Every real-device check | You |
| An Expo account for EAS builds | Builds | You |

## 7. Decisions for you

Each has my recommendation first.

1. **Crash reporting: which service?** The brief forbids third-party analytics for children. I recommend **Sentry for readers aged 13 and over only, with no reader id, no IP address kept and no session replay; nothing at all in kid-safe mode.** It is the standard tool and shows where in the code a crash happened. The cost is that crashes on children's phones go unseen. Option B keeps crash reports in our own database for everyone, with no third party, but gives far less detail and is more work.
2. **Three parts, in the order above?** I recommend yes, starting 7a now.
3. **Who writes the privacy policy and terms?** I recommend I draft both from the app's real behaviour and your lawyer reviews and signs off. The alternative is the lawyer writes them from a fact sheet I supply.
4. **Age rating.** I recommend answering the store questionnaires honestly for history content (references to war, slavery and colonial violence, no graphic depiction), which is likely to give 12+ on Apple and Teen on Google, while kid-safe mode stays for younger readers. This needs your view on how the stories will handle violence.
5. **Screenshots.** I recommend real screens with real launch content, made once it is loaded. The alternative is designed marketing images, which need a designer.
6. **Where the legal pages live.** I recommend the share site, at `/privacy` and `/terms`, so there is one site to run.

## 8. One new setting name

Crash reporting with Sentry needs one public value, the address crash reports are sent to. The brief says the environment names are exact and not to be added to, so **I need your approval to add `EXPO_PUBLIC_SENTRY_DSN`.** It is not a secret. If you prefer no new name, the value can live in the app's config file instead.

## 9. Part 7a: what was built, and what changed

Approved 1 January 2027 with all six recommendations, including the new setting name `EXPO_PUBLIC_SENTRY_DSN`.

Built: crash reporting, the error screen, the funnel report and weekly view, the accessibility fixes, the speed measurements, the placeholder checks, legal links, splash screen and store build settings, Apple and Google sign-in, and the store privacy facts (`docs/store/data-collected.md`).

- **Crash reporting has never sent a report.** It needs a Sentry project and a build on a phone. It compiles into both phone bundles and adds about 2 MB to each.
- **Crash reports will show compiled code** until source maps are uploaded, which needs a Sentry build token kept in EAS. That is a secret with a new name, so I have not added it; it is a decision for part 7b.
- **Apple and Google sign-in have never run.** They are switched off until the providers exist.
- **The error screen has not been seen on screen.** Nothing in the app crashes on demand.
- **Accessibility:** the automated audit found three kinds of problem on 15 screens (plan choices not announced as selected, pictures with no description, unnamed progress bars). All fixed; the audit now finds none. VoiceOver and TalkBack have not been tried.
- **Text size** follows the phone's setting with no upper limit. Very large settings have not been checked for broken layouts.
- **Speed**, measured in a browser slowed four times: Today's first card in about 1.0 s (1.4 s cold), the first Short frame in about 1.0 s, a story's text in about 1.0 s. All inside the targets, so nothing was changed. Phone numbers are still to be measured.
- **Privacy and terms pages are not written.** Profile shows no legal section until they are.
- **The icon and splash art are the existing stand-ins.**

## 10. Part 7b, first step: drafts

Drafted, not reviewed and not published: the privacy policy and terms (`docs/legal/`), with twelve questions for the lawyer, and the store listing text for both stores (`docs/store/listing.md`), checked against the stores' length limits.

Two things the drafts promise that the code does not do yet: deleting hidden ids that go unused for 12 months, and a contact address for privacy requests. The pages are not on the share site and the app does not link to them; both wait for the lawyer.
