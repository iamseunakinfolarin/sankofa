# Phase 5 plan: Explore, accounts, progress, age screen

Status: approved 31 December 2026 with all six recommendations, and built. Section 9 lists what changed during the build.

From the brief: "Browse by pillar, country, era and person; age screen and kid-safe mode; optional sign-in for 13 and over; saves and progress that follow the user."
Done when: "Progress and saves survive a restart and appear on a second phone; an under-13 session creates no account and sends no tracking."

This is the phase with the most legal weight. The brief says: "Do not build tracking or accounts for children on assumptions." So this plan builds the protective side fully and leaves anything that needs the legal check switched off.

## 1. Where Phases 1 to 4 stand

All four are built and in pull requests 1 to 4. None is done by the brief's measure.

- Sankofa's database has the full schema and no content.
- There is no R2 bucket, so no real media has been loaded.
- Nothing has been checked on an iPhone or an Android phone. The daily reminder has never run.

Phase 5 builds on the Phase 4 branch.

## 2. What gets built

### The age screen

- Shown once, at first launch, before anything else.
- **Neutral.** It asks for the year of birth and does not hint at which answer unlocks what.
- **Only the band is kept**: "under 13" or "13 and over", on the device. The year itself is thrown away at once and is never sent anywhere.
- Until it is answered the app does nothing but show it.

### Kid-safe mode (under 13)

- **No account and no sign-in.** The sign-in screen does not exist in this mode.
- **No session and no identifier.** The app only reads published content with the public key, as it does today.
- **Nothing is written to the server.** Saves, likes, reading positions and days opened stay on the device.
- **No links out of the app.** Source web addresses are shown as plain text.
- **No tracking.** There is none in the app yet, and this phase adds none for anyone.
- Everything else works: reading, watching, Today, the reminder.

### Sign-in (13 and over, optional)

- Reading and watching never need an account.
- A reader aged 13 or over can sign in from Profile with an **email address and a six-digit code** sent to it. No password.
- Signing in creates the account. The account holds: the email address, the age band, the favorite language, saves, likes, saved quotes, reading and watching progress, and days opened. Nothing else.
- **Sign out** removes the account's data from that phone.
- **Delete account** is in Profile and removes everything on the server at once. Apple requires this of any app with accounts.

### Saves and progress that follow the reader

- On first sign-in, what is already on the phone is joined with what is on the account. Nothing is lost on either side.
- After that, each change is sent as it happens. Changes made offline wait on the phone and are sent when the connection returns.
- **What follows the reader:** saved stories, Shorts, proverbs, phrases and facts; saved quotes; likes; where they stopped in each story; which stories and Shorts they finished; days opened; favorite language.
- **What stays on each phone:** text size, the reminder and its time, which of today's cards are open.
- Stories show "Continue" where the reader stopped, and a mark when finished. This works with or without an account.

### Explore

- The Explore tab becomes a real browse screen: by **pillar**, by **country**, by **era** and by **person**.
- Each choice opens a page that gathers everything tagged with it: stories, Shorts, people, proverbs and facts.
- Only choices that have published content are shown, each with a count.
- The four Phase 3 lists (Proverbs, Phrases, Great Africans, Did you know) stay, lower on the same screen.

## 3. Schema changes

One new migration. It adds views and one function, and changes one rule. **No tables are added, removed or renamed.** The account tables (`profiles`, `saves`, `likes`, `reading_progress`, `watch_progress`, `daily_opens`) have existed since Phase 1 with their access rules, and have never held a row.

| Change | Why |
| --- | --- |
| Views for Explore: the choices with counts, and the items under each | The app reads them like every other list. |
| A function that deletes the caller's own account | In-app account deletion without a secret key in the app. |
| `profiles.age_band` may only be "13 and over" | An under-13 reader never has an account, so the database refuses to hold one. |
| Two small fixes to `daily_opens` so a day can be recorded twice without error | Needed when two phones record the same day. |

**Risk: this is the first time real people's data enters the database.** The access rules ("a reader sees only their own rows") were written in Phase 1 and tested then. This phase tests them again with two real accounts trying to read each other's rows.

One setting outside the migration: Supabase must send a **code** in its sign-in email instead of a link. That is a template setting in the Supabase dashboard (see section 8).

## 4. Left out on purpose

- **Apple and Google sign-in.** Both need store accounts and a custom build, which arrive in Phase 6. Email codes work today in Expo Go. They are added in Phase 6.
- **A hidden session for readers who have not signed in.** The brief suggests one. It is only needed to count free limits, so it belongs to Phase 6 and to the legal check.
- **Analytics and attribution.** Phase 6, for 13 and over only.
- **The parental gate for purchases.** Phase 6, after the legal check.
- **Search.** Not in the brief.
- **Privacy policy and terms text.** Phase 7. Profile gets the two rows, marked "coming".

## 5. Sample content

The placeholder items get a few more tags (two countries, two eras, a second person) so Explore has something to browse.

## 6. How it will be checked

- **Tests** against a throwaway database: Explore gathers the right items under each choice and hides unpublished ones; one account cannot read or change another's rows; deleting an account removes every row; an under-13 profile is refused.
- **Two phones, in the browser first:** two separate browser sessions signed in to a test account on the real database. A save, a quote, a reading position and a finished story made in one appear in the other, and survive a restart.
- **The under-13 proof:** every network request the app makes in kid-safe mode is recorded for a whole session (read, watch, save, like, open Today). The check passes only if there is no sign-in call, no write of any kind and no request to any host but the content server and the media domain.
- **The age screen:** the year typed is not found anywhere in storage or in any request afterwards.
- **The real database:** the migration is applied; the security check is run.
- **iOS and Android bundles** compile.
- **Not provable here:** the sign-in email arriving, and the same checks on real phones. Both need you.

## 7. Decisions for you

Each has my recommendation first.

1. **How do readers sign in during this phase?** I recommend email with a six-digit code, with Apple and Google added in Phase 6. The alternative is to hold all sign-in until Phase 6.
2. **Does a reader who has not signed in get a hidden session?** I recommend no, for now. Their data stays on the phone. This keeps Phase 5 clear of the legal check and is the safer reading of "no accounts for children on assumptions". Phase 6 revisits it for free limits.
3. **Can a wrong answer on the age screen be corrected?** I recommend yes, behind a grown-up check: a short sum a young child is unlikely to solve, in Profile. Without it, an adult who mistypes is locked out of sign-in until they reinstall. The same check is the starting point for the Phase 6 parental gate, subject to the legal review.
4. **Is sharing allowed in kid-safe mode?** I recommend yes. Sharing hands text to the phone's own share sheet; the app collects nothing. Links out of the app stay off. If the legal check says otherwise it is one switch.
5. **What does sign out do to the phone's copy?** I recommend it clears the account's saves and progress from that phone, since phones are shared in families. The alternative keeps them.
6. **What is the youngest age for an account?** I recommend 13, as the brief says. Some countries set 14 to 16 for consent. That is a question for the legal check, and the number is one config value.

## 8. What I need from you

- **Approval of this plan**, with any changes to the six decisions.
- **One Supabase setting.** In the dashboard for Sankofa's project: Authentication, Email Templates, "Magic Link". Change the body so it shows the code (`{{ .Token }}`) instead of a link. I will give the exact text when the build reaches it. Supabase's built-in email sender allows only a few messages an hour, which is enough for testing; a proper sender is a Phase 7 item.
- **The legal check**, when you can start it. The brief wants it before Phase 6. The questions for it so far: the age screen wording, the grown-up check, sharing in kid-safe mode, the minimum account age by country, and whether a hidden session is allowed for 13 and over.
- **Still open:** the R2 bucket, sample content, and two phones with Expo Go.

## 9. What changed during the build

- **The age rule is stricter than "13 this year".** A year of birth cannot say whether this year's birthday has passed. A reader who might still be 12 is treated as under 13. Some 13-year-olds will therefore get kid-safe mode until the next January. The grown-up check in Profile is the way out.
- **No change to `daily_opens` was needed.** Recording the same day from two phones already worked.
- **No extra placeholder tags were needed.** The placeholder content already had two countries, an era and a person.
- **Days opened are now kept as a list of dates**, not three numbers, so they can be joined across phones.
- **Finished Shorts** are recorded and follow the reader. They show as a tick in Explore's lists only.
- **Saved Shorts and liked Shorts follow the reader**, but Profile still does not list saved Shorts. That was true before this phase.
- **The two-phone check ran against a local copy of the database**, not the real one. The real project has no content to save, and sign-in there needs the email step. The local copy runs the same migrations and the same access rules, with test readers signed in directly.
- **Sign-in by email code has not run end to end.** The app's side is built and it does ask the server for a code. Receiving the code and signing in with it needs the Supabase email template change and a real inbox.
- **Supabase's security check now shows one warning**, on the delete-account function. It is the expected shape for that function: it must be allowed to remove the caller's own user.
