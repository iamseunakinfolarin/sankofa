# Prime Sphere apps (first app: Sankofa)

A family of small subscription apps in one shape: stories to read, short vertical videos, a daily ritual.
This repo is the shared engine plus the first app. The phase plans are in `docs/plans/`.

## Rules that never bend

1. **Every story is factual and sourced.** At least two sources per story. Nothing is published without a named reviewer and a review date. The database enforces this (see "Publishing rules").
2. **History is told honestly.** Contested events present the documented facts and say where historians disagree. No side in current party politics.
3. **Living people:** the documented public record only. Political history about living people gets a legal read before publishing (`needs_legal_review`, `legal_reviewed_at`).
4. **No live AI in the app.** No language-model, speech-synthesis or transcription call from the app or its backend. The app only plays finished, human-reviewed files.
5. **Languages are voiced by native speakers.** Never synthesized voices. A phrase cannot be published without `audio_key` and `speaker_credit`.
6. **Children's data is protected.** No personal data or tracking for under-13s without verifiable parental consent. Until the age screen exists (Phase 5) the app creates **no session and no identifier at all**: content is read with the publishable key only, and likes, saves and preferences stay on the device.
7. **Every Short is labeled** "A dramatized retelling" when it uses reconstructed scenes or voices, and shows its sources.
8. **Images are honest.** Generated art is never presented as a photograph. Archival photos carry source and licence.
9. **No comments, no user-generated content** in version 1.

Also: nothing in the app says Sahara Reporters. The app name comes only from `EXPO_PUBLIC_APP_NAME`; never write it in code or copy.

## Layout

```
apps/sankofa/            The app: config, theme, route stubs, content manifests
  app.config.ts          Expo config (no bundle identifier yet, on purpose)
  src/sankofa.config.ts  defineApp(): name, theme, fonts, limits, prices
  src/app/               Expo Router routes. One-line re-exports of engine screens
  content/               JSON and Markdown only. Media files are gitignored
packages/engine/         Everything shared: screens, player, data access, theme types
  supabase/migrations/   The schema. Every app's Supabase project runs these
packages/content-tools/  content:ingest, content:publish, content:check (Node, holds secrets)
  dev/                   Builds the static web demo's files (no Supabase or R2 needed)
docs/                    plans/, content-format.md
```

**Engine and app split.** Anything app-specific is config or content in `apps/<app>`. The test: a second app is a copy of `apps/sankofa` with a new config file and new content, with no engine changes. Pillars are rows, not code. If a change to the engine would only make sense for Sankofa, it belongs in config.

**One Supabase project per app.** There is no `app_id` column. Do not add one.

## Environment variables

Exact names; do not rename or add variants. One `.env.local` at the repo root (gitignored); `.env.example` lists the names. Never ask for a key in chat.

App (public, shipped in the app): `EXPO_PUBLIC_APP_NAME`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_MEDIA_BASE_URL`, `EXPO_PUBLIC_SHARE_BASE_URL`, `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`.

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
pnpm db:migrate                              # supabase db push; link the project first
pnpm demo:web                                # static web demo with placeholder Shorts (what Vercel builds)
```

- Database tests need any Postgres server to create a throwaway database on:
  `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres pnpm test`. Without it they are skipped.
- Install Expo libraries with `npx expo install <pkg>` from `apps/sankofa` so versions match the SDK, then add the same version to `packages/engine` `devDependencies` and `peerDependencies` if the engine imports it.
- Builds use EAS (from Phase 6). Phase 1 to 5 run in Expo Go; every library so far is included in it. (`expo-notifications` works there for local reminders only, and warns about push on Android; that warning is expected.)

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

- Story text lives in `story_bodies`, apart from the `stories` row, so Phase 6 can lock paid text by changing one policy. Do not put story text back on `stories` or into a list view.
- The app reads three views: `collections_list`, `stories_list` (no text) and `story_page` (one story with text, tags, sources and its Short).
- Block ids (`b1`, `b2`, ...) are permanent. Saved quotes and reading positions point at them. `assignBlockIds` in `content-tools/src/story.ts` keeps them across edits; never renumber.
- Anything opened is kept on the device (`data/cache.ts`, keys start `psc:`) and shown when there is no network. Saves, quotes, reading positions and text size are on the device only (`device/reading.ts`) until accounts exist.
- New screens are engine components; the app adds a one-line route file under `src/app/`.

## Proverbs, phrases, people and facts

- Screens are in `engine/src/daily/`; data hooks in `data/daily.ts`. The app reads `proverbs_list`, `phrases_list`, `facts_list`, `people_list` (featured people only) and `person_page` (any published person, with linked stories and Shorts).
- Until Explore (Phase 5) exists, the Explore tab is a plain index of these four kinds.
- Recordings play through `useRecordings` (`daily/usePhraseAudio.ts`), one at a time, with the silent switch overridden. On phones a recording is saved to the device on first play (`device/audioFile.ts`); the web build plays from the address (`audioFile.web.ts`).
- Placeholder audio in tests and the demo is a plain tone. Never generate speech, even as a placeholder.
- Text in a script the fonts have not been checked for is refused at ingest (`fontsCanDraw` in `content-tools/src/schemas.ts`). Add the font first, then widen that check.

## Today

- The screen is `engine/src/today/TodayScreen.tsx`. It reads one row of the `today_cards` view: the row for the reader's own calendar day (`device/day.ts`, `data/today.ts`).
- **The database picks the day's cards**, in `daily_cards(date)`: the `daily_schedule` row, and for any slot that is empty, missing or unpublished, the published items of that kind taking turns by date. Do not move picking into the app; Phase 6 limits free readers there.
- A reader can see the schedule only from yesterday to tomorrow. The static demo cannot move with the clock, so its `today_cards` file holds a year of days, worked out as the owner.
- Opened cards, days opened (the streak), the favorite language and the reminder setting are on the device only (`ps:today:opened`, `ps:streak`, `ps:favoriteLanguage`, `ps:reminder`) until accounts exist. A streak never warns or nags.
- The daily reminder is a local notification the phone schedules for itself (`device/reminder.ts`). No push token is requested. Its wording is fixed. The web build has no reminder (`reminder.web.ts`).
- Schedule files are `content/schedule/<year>-<month>.json`. `content:check` lists unscheduled days and scheduled items that are not published.

## Media

- Columns store keys, not URLs. The app builds URLs with `EXPO_PUBLIC_MEDIA_BASE_URL`.
- Keys contain a content hash: `paid/shorts/<slug>/video.<hash>.mp4`. Same file, same key; changed file, new key.
- `public/` is open. `paid/` will be locked behind an access check in Phase 6 (R2 signed URLs do not work on a custom domain, so that needs a Worker or token rules).
- Shorts are single MP4 files (H.264, AAC, 720x1280, about 1.8 Mbps, fast start). Ingest refuses files that are not fast start.

## Working rules

- One phase at a time. Write `docs/plans/phase-N.md` and wait for approval before application code.
- Flag schema risk before any migration. Add new migrations; never edit one that has been applied to a real project.
- Lean over complete. If it is not in the phase, leave it out and note it.
- Expo changes between SDK releases. Check the installed type definitions (`node_modules/<pkg>/build/*.d.ts`) or the current docs before using an Expo or React Native API; do not rely on memory.
- Fonts must draw Yoruba, Igbo and Hausa letters and tone marks. Check a font's coverage before adopting it (Fraunces failed; Noto Serif Display and Inter pass).
- Verify on real devices or simulators. Passing type checks is not "done".
- Each phase ends with a push and a pull request.
