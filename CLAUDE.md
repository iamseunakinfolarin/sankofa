# Prime Sphere apps (first app: Sankofa)

A family of small subscription apps in one shape: stories to read, short vertical videos, a daily ritual.
This repo is the shared engine plus the first app. The phase plans are in `docs/plans/`.

## Rules that never bend

1. **Every story is factual and sourced.** At least two sources per story. Nothing is published without a named reviewer and a review date. The database enforces this (see "Publishing rules").
2. **History is told honestly.** Contested events present the documented facts and say where historians disagree. No side in current party politics.
3. **Living people:** the documented public record only. Political history about living people gets a legal read before publishing (`needs_legal_review`, `legal_reviewed_at`).
4. **No live AI in the app.** No language-model, speech-synthesis or transcription call from the app or its backend. The app only plays finished, human-reviewed files.
5. **Languages are voiced by native speakers.** Never synthesized voices. A phrase cannot be published without `audio_key` and `speaker_credit`.
6. **Children's data is protected.** No personal data or tracking for under-13s without verifiable parental consent. The age screen comes first and keeps only the age group, on the device. In kid-safe mode (under 13) the app creates **no session and no identifier at all**, writes nothing to the server and has no links out; content is read with the publishable key only. Only a reader aged 13 or over who chooses to sign in gets an account. See "Age, accounts and sync".
7. **Every Short is labeled** "A dramatized retelling" when it uses reconstructed scenes or voices, and shows its sources.
8. **Images are honest.** Generated art is never presented as a photograph. Archival photos carry source and licence.
9. **No comments, no user-generated content** in version 1.

Also: nothing in the app says Sahara Reporters. The app name comes only from `EXPO_PUBLIC_APP_NAME`; never write it in code or copy.

## Layout

```
apps/sankofa/            The app: config, theme, route stubs, content manifests
  app.config.ts          Expo config. The identifier com.primesphere.sankofa is permanent
  eas.json               EAS build profiles (development, ios-simulator, preview, production)
  src/sankofa.config.ts  defineApp(): name, theme, fonts, limits, prices
  src/app/               Expo Router routes. One-line re-exports of engine screens
  content/               JSON and Markdown only. Media files are gitignored
packages/engine/         Everything shared: screens, player, data access, theme types
  supabase/migrations/   The schema. Every app's Supabase project runs these
  supabase/functions/    Edge functions (the RevenueCat webhook)
apps/sankofa-share/      Sankofa's share site (Next.js): settings and one-line route files
packages/share-site/     The share site's pages, shared by every app
packages/content-tools/  content:ingest, content:publish, content:check (Node, holds secrets)
  dev/                   Builds the static web demo's files (no Supabase or R2 needed)
docs/                    plans/, content-format.md
```

**Engine and app split.** Anything app-specific is config or content in `apps/<app>`. The test: a second app is a copy of `apps/sankofa` with a new config file and new content, with no engine changes. Pillars are rows, not code. If a change to the engine would only make sense for Sankofa, it belongs in config.

**One Supabase project per app.** There is no `app_id` column. Do not add one.

## Environment variables

Exact names; do not rename or add variants. One `.env.local` at the repo root (gitignored); `.env.example` lists the names. Never ask for a key in chat.

App (public, shipped in the app): `EXPO_PUBLIC_APP_NAME`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_MEDIA_BASE_URL`, `EXPO_PUBLIC_SHARE_BASE_URL`, `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`, `EXPO_PUBLIC_SENTRY_DSN` (added in Phase 7 with the owner's approval; the only addition to the brief's list).

Scripts and functions only (secret): `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `REVENUECAT_WEBHOOK_SECRET`.

The engine never reads `process.env`. The app's config file reads the `EXPO_PUBLIC_` values and passes them to `defineApp`.

## Commands

```
pnpm install
pnpm start                                   # Expo dev server for Sankofa (scan with Expo Go)
pnpm typecheck
pnpm test                                    # set TEST_DATABASE_URL to include the database tests
npm run content:ingest -- apps/sankofa/content
npm run content:publish -- <slug> [more]     # or <type>:<slug>; add --undo to unpublish
npm run content:check
npm run launch:check                         # yes or no: is three months of real content loaded?
npm run growth:report                        # the funnel by source and by week
pnpm db:migrate                              # supabase db push; link the project first
pnpm demo:web                                # static web demo with placeholder Shorts (what Vercel builds)
```

- Database tests need any Postgres server to create a throwaway database on:
  `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres pnpm test`. Without it they are skipped.
- Install Expo libraries with `npx expo install <pkg>` from `apps/sankofa` so versions match the SDK, then add the same version to `packages/engine` `devDependencies` and `peerDependencies` if the engine imports it.
- Builds use EAS (`eas build --profile development`). The app no longer runs fully in Expo Go: `react-native-purchases` needs a development build (in Expo Go the store is simply reported as unreachable). Phase 1 to 5 libraries are all in Expo Go. (`expo-notifications` works there for local reminders only, and warns about push on Android; that warning is expected.)

## Web demo

`pnpm demo:web` exports the web build and copies `packages/content-tools/dev/demo-site/` into it: one JSON file per database view, three placeholder clips, five placeholder stories and a few placeholder proverbs, phrases, facts and one person. It needs no Supabase or R2, and `vercel.json` deploys it. It is for trying the app in a browser, not a product: the clips are test cards. Regenerate the demo files with `tsx dev/build-demo-site.ts <local postgres url>` from `packages/content-tools` after a schema or player change. In the demo, `EXPO_PUBLIC_SUPABASE_URL=/` means "this same site" (web only): the engine then reads the JSON files and applies `eq` filters, order and limit itself (`data/staticBackend.ts`). A query that needs any other filter must be added there, or the demo breaks.

## Sankofa's Supabase project

- Sankofa's database is the project with ref `ahygofcjwfhzbyqbuxwe` (us-east-1), created 31 December 2026. Its URL is `https://ahygofcjwfhzbyqbuxwe.supabase.co`. The publishable key is read from the project's API settings, not stored in git.
- Every migration in `supabase/migrations/` **has been applied there** and is frozen: a schema change is a new migration file, applied to the project in the same change. (`init` was applied in three parts: `init_1_tables`, `init_2_rules`, `init_3_access`.)
- A new table or view picks up Supabase's default privileges. Each migration that creates one must `revoke all ... from anon, authenticated` and then grant only what is meant.
- Because it was applied in parts under other names, do not run `supabase db push` against this project without first marking the init migration as applied (`supabase migration repair --status applied <each version>`).
- The project holds no content yet. `content:ingest` needs `SUPABASE_SECRET_KEY` and the `R2_*` values in `.env.local`.

## Publishing rules (enforced by database triggers)

- Publishing needs `reviewed_by`, `reviewed_at` and enough sources: story 2, Short 1, fact 1.
- A Short also needs its video, poster, captions and duration. A phrase needs audio and a speaker credit. A proverb needs `people_group`.
- A featured person (`is_featured`, a Great African) needs a profile and one source, a credit if there is a portrait, and `legal_reviewed_at` if living.
- A story needs text. A story that tags a living person needs `legal_reviewed_at`, whether or not it was flagged.
- A collection needs at least one published story, so publish stories first.
- A published item cannot drop below its minimum sources. Unpublish first.
- Slugs are permanent (they become share links). Changing one is refused.
- `content:ingest` validates the whole folder first and writes nothing if anything is wrong. It never publishes.

## Stories

- Story text lives in `story_bodies`, apart from the `stories` row; its policy is the paid lock. Do not put story text back on `stories` or into a list view.
- The app reads `collections_list`, `stories_catalog` (listings with `is_locked` for this reader) and `story_page` (one story with text or, when locked, its opening; tags, sources and its Short). `stories_list` is the plain listing other views build on; never add a per-reader column to it (the daily picks read it).
- Block ids (`b1`, `b2`, ...) are permanent. Saved quotes and reading positions point at them. `assignBlockIds` in `content-tools/src/story.ts` keeps them across edits; never renumber.
- Anything opened is kept on the device (`data/cache.ts`, keys start `psc:`) and shown when there is no network. Saves, quotes, reading positions and text size are kept on the device (`device/reading.ts`); a signed-in reader's also go to their account.
- New screens are engine components; the app adds a one-line route file under `src/app/`.

## Proverbs, phrases, people and facts

- Screens are in `engine/src/daily/`; data hooks in `data/daily.ts`. The app reads `proverbs_list`, `phrases_list`, `facts_list`, `people_list` (featured people only) and `person_page` (any published person, with linked stories and Shorts).
- The Explore tab lists these four libraries under its browse choices.
- Recordings play through `useRecordings` (`daily/usePhraseAudio.ts`), one at a time, with the silent switch overridden. On phones a recording is saved to the device on first play (`device/audioFile.ts`); the web build plays from the address (`audioFile.web.ts`).
- Placeholder audio in tests and the demo is a plain tone. Never generate speech, even as a placeholder.
- Text in a script the fonts have not been checked for is refused at ingest (`fontsCanDraw` in `content-tools/src/schemas.ts`). Add the font first, then widen that check.

## Today

- The screen is `engine/src/today/TodayScreen.tsx`. It reads one row of the `today_cards` view: the row for the reader's own calendar day (`device/day.ts`, `data/today.ts`).
- **The database picks the day's cards**, in `daily_cards(date)`: the `daily_schedule` row, and for any slot that is empty, missing or unpublished, the published items of that kind taking turns by date. It runs as the owner so the picks are the same for free readers and subscribers. Readers cannot call it; they reach it through `today_cards`. Do not move picking into the app.
- A reader can see the schedule only from yesterday to tomorrow. The static demo cannot move with the clock, so its `today_cards` file holds a year of days, worked out as the owner.
- Opened cards and the reminder setting are on the device only (`ps:today:opened`, `ps:reminder`). Days opened (`ps:days`, a list of dates) and the favorite language (`ps:favoriteLanguage`) are on the device and, for a signed-in reader, in their account. A streak never warns or nags.
- The daily reminder is a local notification the phone schedules for itself (`device/reminder.ts`). No push token is requested. Its wording is fixed. The web build has no reminder (`reminder.web.ts`).
- Schedule files are `content/schedule/<year>-<month>.json`. `content:check` lists unscheduled days and scheduled items that are not published.

## Age, accounts and sync

- **Age screen** (`account/AgeScreen.tsx`): shown by `AppRoot` instead of the app until answered. It asks the year of birth, keeps only `ps:ageBand` (`under_13` or `13_plus`) and never stores or sends the year. A year that might still be under the age counts as under. The age is `minimumAccountAge` in the app config.
- **Kid-safe mode** is everything `useKidSafe()` guards. `AccountProvider` creates the only client that can hold a session, and only for `13_plus`; in kid-safe mode it does not exist, so nothing can sign in or write. Any new feature that writes to the server, identifies the reader, or links out of the app must check `useKidSafe()` / `useLinksOut()`. No analytics exist yet; when they arrive (Phase 6) they are for 13 and over only.
- **Sign-in** is email plus a six-digit code (`signInWithOtp`, `verifyOtp`). Apple and Google sign-in are not built yet (they need the store accounts). The Supabase "Magic Link" email template must show `{{ .Token }}`.
- **Sync** (`account/sync.ts`) compares the phone, the account and the last agreed state (`ps:sync:base`), so offline changes are found at the next sync. To make something new follow the reader: give its device record the server id, add it to `Snapshot`, and to `ACCOUNT_VALUES` so sign-out clears it.
- Sign-out clears the account's data from the phone. `delete_my_account()` deletes the caller's user and, by cascade, every row of theirs. It is a `security definer` function on purpose; Supabase's advisor warns about it and that warning is expected.
- The database refuses a profile with any age band but `13_plus`.
- **Trying accounts on one machine:** `packages/content-tools/dev/local-backend.ts` builds a database with placeholder content and two test readers; put PostgREST in front of it. Supabase's sign-in service is not part of that, so the email-code step can only be tried against the real project.

## Free and paid (Phase 6a)

- **The server decides.** `has_access()` is the one question: does the caller hold an `access_grants` row that covers now. The app's `account.access.subscribed` is for display only and unlocks nothing.
- **What is free** (`20270101000000_access.sql`): every Today card, the first story of each collection (or `is_free`), every fact, and anything on a Today card from yesterday to tomorrow (`open_item_ids()`). Story text, proverbs, phrases and Great Africans outside that need access; the policies on `story_bodies`, `proverbs`, `phrases` and `people` enforce it. People who are only named in stories (`is_featured = false`) stay readable.
- **A locked story** returns its opening (up to the first paragraph) with `is_locked = true`. A locked proverb, phrase or Great African is simply not returned; the screens show a lock instead of "not found" (`LoadedScreen paid`).
- **Shorts: any three a day.** `start_short(short, day)` counts for any reader with a session; `subscription/access.ts` counts on the phone when there is none (kid-safe mode). The limit is `free_shorts_per_day()` in the database and `limits.freeShortsPerDay` in the app config; keep them equal. **The video files themselves are not locked per reader**: that would need an identifier for every reader, including children.
- **Content is read with the reader's own client** when there is one (`ReaderProvider` in `config/app.tsx`), so the server knows whose access to check. `useCached` reads again when the reader or their access changes.
- **Hidden session** (`hiddenSession` in the app config): a reader aged 13 or over who has not signed in gets an anonymous Supabase session, a random id with no email, so Shorts can be counted. It needs "Allow anonymous sign-ins" on in the Supabase project; if it is off the app counts on the phone. Nothing is synced for a hidden session. Never created in kid-safe mode. Subject to the legal check.
- **Subscriptions** go through RevenueCat (`subscription/purchases.ts`; the web build has a stub). Buying changes nothing in the app: RevenueCat calls the `revenuecat-webhook` edge function, which calls `apply_subscription_event`, which writes `subscriptions` and one `access_grants` row per product. It is safe to repeat and to receive out of order. The buyer is identified to RevenueCat by their Supabase user id, so an account is needed to subscribe.
- The webhook refuses every request until `REVENUECAT_WEBHOOK_SECRET` is set as a function secret, and is deployed with JWT checking off. In RevenueCat the webhook's authorization header is `Bearer <that secret>`.
- **Kid-safe mode cannot buy.** The paywall explains and offers nothing to tap. Do not add a purchase path there before the legal check.
- The paywall (`subscription/PaywallScreen.tsx`) states price, trial, renewal and how to cancel. No countdowns, no pressure wording.
- Supabase's advisor warns about each `security definer` function here. They are meant: each answers one lock question as the owner and returns only what the caller may know.
- **Not built yet:** the media lock (a Worker in front of `paid/` files; needs the R2 bucket), Apple and Google sign-in, a real purchase.

## Sharing and growth (Phase 6b)

- **Share site.** `packages/share-site` holds the pages; `apps/sankofa-share` is Sankofa's site: `site.ts` (name, colours, store details) and route files that re-export. Deploy it as its own Vercel project with root directory `apps/sankofa-share`, at the address in `EXPO_PUBLIC_SHARE_BASE_URL`. It reads the same `EXPO_PUBLIC_` settings as the app and needs no secret.
- A page is `/<type>/<slug>` for story, short, proverb, phrase, person and fact. It shows only what `share_preview()` returns: a story's opening, a Short's poster, never paid text or media. `/<type>/<slug>/card` is the picture link previews show.
- The site sets no cookie, stores nothing in the browser and loads nothing from third parties. It adds one to a daily total per link source (`link_opens`); crawlers are not counted.
- **Sources.** A link carries `?s=<source>&c=<campaign>` (or the utm names): lower-case letters, digits, `-` and `_`, 40 at most, for example `?s=sahara-web&c=launch`. Anything else is ignored.
- **Attribution** (`growth/Growth.tsx`): the first source a phone sees is kept (`ps:growth`) and recorded once against the reader (`record_attribution`). It comes from the link that opened the app and, on Android, from the Play Store's install referrer. Apple passes nothing at install; iPhone installs per campaign are read from App Store Connect.
- **Conversion events:** `track('open')` once a day and `track('first_story')` once. Trials and purchases come from the webhook. `growth_report` (service role only) gives link opens, installs, first story read, day-7 return, trials and subscriptions per source and campaign.
- **None of this runs in kid-safe mode**: no link is read, nothing is kept on the phone, nothing is sent. The functions refuse a caller with no session.
- When a reader with a hidden session signs in, the hidden reader is deleted so one person is not counted twice.
- **Share cards** (`shared/ShareSheet.tsx`): a proverb, phrase or story quote can be shared as a picture in three shapes, drawn on the phone (`react-native-view-shot`, `expo-sharing`); nothing is uploaded. The web build shares words only.
- **Links open the app** when it is installed: `app.config.ts` adds the share host from `EXPO_PUBLIC_SHARE_BASE_URL`. It only works once `site.ts` has the Apple team id and the Android signing fingerprint, which the site serves under `/.well-known/`.
- Facts have a share page but no screen of their own in the app; a fact link opens the facts list.

## Launch readiness (Phase 7a)

- **Crash reports** (`crash/`): Sentry, started only for readers aged 13 and over and only when `EXPO_PUBLIC_SENTRY_DSN` is set. Never in kid-safe mode. Crashes only: no reader id, no request data, no breadcrumbs, no replay, no screenshots. The web build sends nothing. Source maps are not uploaded yet (`SENTRY_DISABLE_AUTO_UPLOAD` in `eas.json`), so reports show compiled code until a build token is set up in EAS.
- **Error screen** (`shell/ErrorScreen.tsx`): the app's root layout exports it as `ErrorBoundary`. It stands outside the app's own setup, so it uses plain colours.
- **Apple and Google sign-in** (`account/providers.ts`) are built and switched off (`signIn` in the app config). They need the providers set up in Supabase. Apple's must be offered wherever Google's is.
- **Legal links** appear in Profile and on the paywall once `legal` in the app config has addresses. In kid-safe mode they are shown as text, not links.
- **No placeholders:** `test/placeholders.test.ts` fails if any screen says it is unfinished. `npm run launch:check` fails while published content reads like a stand-in or falls short of the launch numbers.
- **Accessibility:** decorative pictures take `accessible={false} accessibilityLabel=""` (expo-image ignores `alt` on the web); a progress bar needs a label; a radio choice needs `aria-checked`.
- **What each store form should say** is in `docs/store/data-collected.md`. Update it with any change that collects something new.

## Explore

- `daily/ExploreScreen.tsx` reads `explore_index` (choices with counts); `explore/BrowseScreen.tsx` reads `explore_items` for one pillar, country or era. A person opens their person page.
- Both views are built on the list views, so they can only contain published items. Shorts are found through the story they retell.

## Media

- Columns store keys, not URLs. The app builds URLs with `EXPO_PUBLIC_MEDIA_BASE_URL`.
- Keys contain a content hash: `paid/shorts/<slug>/video.<hash>.mp4`. Same file, same key; changed file, new key.
- `public/` is open. `paid/` is to be locked by a Worker that asks the database whether the caller may see the item that owns the file (R2 signed URLs do not work on a custom domain). Not built yet: it needs the bucket.
- Shorts are single MP4 files (H.264, AAC, 720x1280, about 1.8 Mbps, fast start). Ingest refuses files that are not fast start.

## Working rules

- One phase at a time. Write `docs/plans/phase-N.md` and wait for approval before application code.
- Flag schema risk before any migration. Add new migrations; never edit one that has been applied to a real project.
- Lean over complete. If it is not in the phase, leave it out and note it.
- Expo changes between SDK releases. Check the installed type definitions (`node_modules/<pkg>/build/*.d.ts`) or the current docs before using an Expo or React Native API; do not rely on memory.
- Fonts must draw Yoruba, Igbo and Hausa letters and tone marks. Check a font's coverage before adopting it (Fraunces failed; Noto Serif Display and Inter pass).
- Verify on real devices or simulators. Passing type checks is not "done".
- Each phase ends with a push and a pull request.
