# Phase 1 plan: Foundation and Shorts

Status: **waiting for Seun's approval.** No application code is written until this is approved.
Written 25 December 2026, against the Sankofa brief dated 24 December 2026.

Done when: three sample Shorts are ingested with one command and play from R2 on an iPhone and an Android phone, with captions drawn by the app.

## 1. Decisions that are costly to change (please read these first)

### 1.1 One Supabase project per app (not a shared project with `app_id`)

Recommendation: **each Prime Sphere app gets its own Supabase project.** The engine owns the migrations, and every app's project runs the same migrations.

Why:

- **Accounts are per project.** Supabase auth has one user table per project. In a shared project, a person who signs up to Sankofa would already "exist" in the next app, and Apple and Google sign-in would have to be configured for five bundle ids in one place. Separate brands should have separate accounts.
- **Simpler, safer row level security.** With `app_id`, every policy on every table must filter by app, and one missed filter leaks one app's data into another. With one project per app there is nothing to filter.
- **Children's data stays contained.** A legal answer for one app (for example a stricter under-13 rule) can be applied to that app's project without touching the others.
- **Independent failure, limits and billing.** A bad migration, a traffic spike or a paused project affects one app. An app can be sold or shut down cleanly.
- **It matches what exists.** `bible-shorts` is already its own project.

Cost: roughly 10 USD a month of compute per extra project on the Pro plan, and migrations have to be applied to each project. A single script (`pnpm db:migrate`) handles the second point.

Consequence for the schema: **no `app_id` column anywhere.**

### 1.2 Translations: a translations table, not a `locale` column

Recommendation: keep the base text (English at launch) in the main columns exactly as the brief lists them, and add one generic table in the first migration:

`translations (item_type, item_id, locale, fields jsonb, reviewed_by, reviewed_at)`, primary key `(item_type, item_id, locale)`.

Why: a `locale` column makes every translated story a separate row, so sources, tags, the daily schedule, saves and reading progress would all have to be duplicated or regrouped per language. With a translations table there is one story with one permanent slug, and a new interface language is new rows. The table ships empty; the app reads through one helper that falls back to the base text.

Each content row also gets `source_locale` (default `en`), so nothing assumes English. This is separate from `language_id` on proverbs and phrases, which names the language being taught.

### 1.3 Store listing: a general app with a kid-safe mode, not the Kids category

Recommendation: list as a **general audience app** with a neutral age screen and a kid-safe mode. On Google Play, declare a mixed audience (children and adults).

Why:

- The primary audience is 16 to 35. The whole growth plan (section 11) depends on attribution and analytics for those users. Apple's Kids category forbids third-party analytics and applies parental gates to every user, and an app that enters it is expected to stay bound by its rules.
- Some political history content (coups, the civil war) will probably earn an age rating above the youngest band, which does not fit a Kids listing.
- A kid-safe mode gives under-13 users the protections the law asks for without imposing them on adults.

This is my reading of the store rules, not legal advice. It goes to the legal check Seun owes before Phase 6, and I will re-read both stores' current children's policies when Phase 5 starts.

### 1.4 No session before the age screen

The brief says "an anonymous session from first launch". An anonymous Supabase session creates a permanent user id, which children's privacy law can treat as personal data. Since the age screen arrives in Phase 5:

- **Phases 1 to 4 create no session at all.** Published content is readable with the publishable key alone. Progress, saves and streaks live on the device.
- **Phase 5** shows the age screen first, then creates an anonymous session only for users 13 and over.

This costs nothing now and avoids ever having issued an identifier to a child.

### 1.5 Other schema points to settle in the first migration

| Point | What I will do |
| --- | --- |
| Reviewer on every content type | The brief puts `reviewed_by` and `reviewed_at` only on `stories`, but rule 4 says nothing ships without a reviewer. I will add both columns to `shorts`, `proverbs`, `phrases`, `facts`, `people` and `collections`. |
| Publishing is enforced by the database | A trigger refuses `is_published = true` unless the row has a reviewer, a review date and enough sources (two for stories, one for Shorts and facts). So a mistake in a script cannot publish unreviewed content. |
| Legal read | Add `needs_legal_review` to `stories` (set in the manifest for political history about living people). Publishing fails while it is true and `legal_reviewed_at` is empty. Add `is_living` to `people`. |
| Slugs | Unique per table, and a trigger blocks any change to a slug once set. |
| Join tables (`content_sources`, `content_tags`, `saves`, `likes`) | Keep the brief's `item_type` plus `item_id` shape. `item_type` is checked against a fixed list, ids are UUIDs, and a trigger confirms the item exists and cleans up when it is deleted. |
| Story body | `body` is `jsonb`: an ordered list of blocks (heading, paragraph, image, quote), each with a stable id. Paragraph ids are what quote saving and reading progress will point at in Phase 2. Authors still write Markdown; ingest converts it. |
| Shorts order | Add `published_at` and `sort_order` to `shorts` so the feed has a defined order. `story_id` is optional so sample Shorts can arrive before their stories. |
| Media keys | Keys include a short content hash, for example `shorts/<slug>/video.3fa9c1d2.mp4`. Same file gives the same key (safe to run twice), and a changed file gets a new key, so the CDN never serves a stale video. |
| Free and paid media | Two key prefixes from day one: `public/` and `paid/`. Phase 6 can then lock `paid/` without renaming anything. Note for Phase 6: R2 signed URLs do not work on a custom domain, so paid media will need a small Worker or Cloudflare token rules in front of it. |
| Access for clients | Row level security on every table, plus explicit grants. Clients can read published content and their own rows. `subscriptions` and `access_grants` are never writable by a client. |

All tables in section 12 of the brief are created now, including the ones that later phases use, so the shape is reviewed once.

## 2. What I will build

1. **Monorepo.** pnpm workspaces:

   ```
   apps/sankofa/      config, theme, route stubs, content/ (JSON and Markdown only)
   packages/engine/         player, captions, tab shell, theme system, data access, config types,
                            supabase/migrations
   packages/content-tools/  ingest, publish and check commands (Node only, holds the secret keys)
   docs/                    plans, content-format.md
   ```

   Route files in the app are one-line re-exports of engine screens, so a second app is a copy of `apps/sankofa` with new config and content.

2. **App config.** One `defineApp({...})` file holding name (from `EXPO_PUBLIC_APP_NAME`), theme, fonts, tabs, free limits, prices, product ids and share-card settings. The name appears nowhere else. Pillars come from the database, not code.

3. **Schema.** The first migration, as described in section 1, applied to a new Supabase project.

4. **Content commands.** `content:ingest`, `content:publish` and `content:check` as in section 13 of the brief, with Zod validation of every manifest, upload to R2 and upserts. `docs/content-format.md` records the formats, including `captions.json`:

   ```json
   { "version": 1, "language": "en",
     "cues": [ { "start_ms": 0, "end_ms": 2400, "text": "In 1324, a king left Mali." } ] }
   ```

5. **Four-tab shell.** Today, Shorts, Stories, Explore, and a profile button in the header. The app opens on Shorts. The other three tabs show a plain "coming in a later phase" screen.

6. **Shorts player.** Full-screen vertical paging, tap to pause, thin progress bar, mute, captions on or off, title and pillar, the "A dramatized retelling" label and sources at the end, then "Next short". The next Short is loaded in a second player before the swipe. Like, save and share buttons are drawn but stored on the device only until Phase 5. "Read the full story" appears when a Short has a story and is wired up in Phase 2.

7. **`CLAUDE.md`** with the section 4 rules, env var names, the engine and app split, and how to run, ingest and build. Also `.env.example`.

Left out on purpose: accounts, server-side limits, signed URLs, analytics, and anything in the other tabs.

## 3. Video format

One MP4 per Short: H.264 video, AAC audio, 720 by 1280, about 1.8 Mbps, with the index at the front of the file ("fast start") so playback begins before the download finishes. Ingest rejects files that are not fast start.

Why not adaptive streaming (HLS): the clips are one to two minutes long, expo-video cannot cache HLS on iOS, and a single file is far easier to protect with signed access in Phase 6. A two-minute Short is about 27 MB, and the first two seconds are about 0.5 MB, which meets the two-second target on a slow connection. If testing on real phones disagrees, a lower-bitrate second file is a small addition.

## 4. Libraries and versions

Checked against npm and the Expo SDK 58 docs on 25 December 2026.

| Library | Version | Use |
| --- | --- | --- |
| Expo SDK | 58 (`expo` 58.1.5) | Current stable SDK |
| React Native / React | 0.88.2 / 19.3.0 | As pinned by SDK 58 |
| expo-router | ~58.1.2 | Tabs and routes |
| expo-video | ~58.0.14 | Player. Its docs confirm preloading with a second player and on-device caching for MP4 |
| react-native-reanimated / worklets | 4.7.1 / 0.13.3 | Progress bar, caption and gesture animation |
| react-native-gesture-handler | ~3.3.0 | Tap and swipe |
| expo-image | ~58.0.19 | Posters |
| expo-font, @expo-google-fonts | SDK 58 pins | Fonts |
| @supabase/supabase-js | 2.121.0 | Reads with the publishable key |
| zod | 4.6.7 | Manifest validation |
| @aws-sdk/client-s3 | 3.1197.0 | R2 uploads (R2 speaks the S3 protocol) |
| tsx | 4.23.16 | Runs the content commands |
| Supabase CLI | 3.8.0 | Migrations |
| TypeScript | Version pinned by the SDK 58 template, strict mode | |
| pnpm | 10.28 | Workspaces. Expo detects pnpm monorepos without Metro changes |

No Turborepo yet: with two packages it adds nothing. It can be added when a second app exists.

## 5. Design direction: "Indigo and Ochre"

The `frontend-design` skill named in the brief is not installed in this session, so this direction is my own. If Seun adds the skill to `.claude/skills/`, I will rerun it before building screens.

- **Shorts (dark, cinematic).** Warm near-black `#0E0B09`, text in soft white `#F4EEE4`, one accent in ochre `#D99A2B` for the progress bar and active states. Controls stay small and sit at the edges so the picture leads. Captions in a bold sans, two lines at most, in the lower third on a soft shadow, not a box.
- **Stories and Today (light, typographic).** Paper `#F7F1E6`, ink `#1B1714`, deep indigo `#27306B` (the blue of indigo-dyed cloth) for headings and links, laterite red `#B5482A` used sparingly for pillar marks and emphasis.
- **Pattern.** Thin geometric line motifs drawn fresh for the app, taking their rhythm from woven and dyed cloth across the continent (strip weaving, resist dye, mud cloth). They appear as dividers, pillar marks and card edges, never as wallpaper. No flags, maps-as-logos, animals or sunsets. No copying of symbols that carry specific sacred or royal meaning.
- **Type.** Fraunces for display titles, Noto Serif for story text, Inter for the interface. The body and interface fonts were chosen for one hard requirement: they must draw Yoruba, Igbo and Hausa letters and tone marks correctly (ẹ́, ọ̀, ṣ, ị, ụ, ṅ, ɓ, ɗ, ƙ, ƴ). I will test every sample phrase and proverb in each font before locking them. Fonts are config, so the next app can swap them.

Phase 1 only builds the Shorts side and the tab bar, so the light side can be adjusted before Phase 2.

## 6. How it will be verified

In this cloud workspace I can check: type checks, tests for the ingest rules (missing source, missing reviewer, run-twice safety), a real ingest into Supabase and R2, and the player in a web build driven by a browser.

I cannot run an iPhone simulator or reach a phone from here. Every Phase 1 library is included in Expo Go, so the device check is: Seun runs `pnpm start` on his computer and scans the code with Expo Go on an iPhone and an Android phone, or connects his computer to this session so I can drive a simulator. Phase 1 is not "done" until that check passes on both.

## 7. Changes I am proposing to the brief

1. Section 10: no anonymous session until after the age screen (1.4 above).
2. Section 12: reviewer columns on all content tables, `needs_legal_review`, `people.is_living`, `shorts.published_at` and `sort_order`, `source_locale`, the `translations` table, and `shorts.story_id` optional.
3. Section 13: "stable keys" becomes "keys that include a content hash", with `public/` and `paid/` prefixes.
4. Section 14: pnpm workspaces without Turborepo for now.
5. Section 17 mentions `frontend-design`; it is not available here (section 5 above).

## 8. What I need from Seun

1. **Approval of this plan**, especially section 1.
2. **The GitHub repo.** `iamseunakinfolarin/sankofa-app` does not exist yet, or Claude's GitHub access does not cover it. Until it does, nothing can be pushed and work in this session is temporary.
3. **A Supabase project for this app.** The account has only `bible-shorts`, which I will not touch. I can create a `sankofa` project through the Supabase connection if Seun says yes (it adds a monthly compute charge), or he can create it.
4. **An R2 bucket with a custom domain**, and its four `R2_*` values saved as secrets in this environment's settings (not in chat). The environment also has to allow the R2 upload host.
5. **Three sample Shorts**, each with video, poster, captions and sources. If they are not ready, I can generate three plain placeholder clips (title cards with timed captions, clearly marked as test files) to prove the pipeline, and swap in real ones later.
6. **How the phone check will happen** (section 6): Expo Go on his own computer, or a connected computer.
7. Still open from the brief, not blocking Phase 1: name checks for "Sankofa", narrator, and the review process.

## 9. Naming (added after the Sankofa brief)

- The display name stays in one config value. Folder and repo names use `sankofa` and are cheap to rename.
- **The bundle identifier is the one name that cannot change after a store release.** It is not needed until the first store build, so it is left unset in Phase 1 and chosen only after the name checks pass.
- The brief asks for name checks "before Phase 7". Phase 6 creates the store app records, the subscription products and the share-link domain, so the checks should be finished **before Phase 6**.
- If the brand uses the Sankofa adinkra symbol (the bird or the heart), include the right to use it in the name and trademark check.

## 10. What changed during the build

- **Title font.** Fraunces does not contain the Hausa hooked letters (ɓ, ɗ, ƙ, ƴ), the Igbo ṅ or the dot-below mark, so titles use **Noto Serif Display** instead. Inter passed the same check. Noto Serif (planned for story text in Phase 2) also passes.
- **Animation libraries.** `react-native-reanimated` and `react-native-gesture-handler` are installed because Expo Router expects them, but the player does not use them directly: paging is a native list, and the progress bar and captions update ten times a second without them.
- **Added libraries:** `expo-linear-gradient` ~58.0.4 (the shade behind the title), `@react-native-async-storage/async-storage` 2.2.0 (likes, saves and preferences on the device), `@expo/vector-icons` ^15.1.1. TypeScript is 6.0, the version the SDK 58 template pins.
- **Ingest scope.** The ingest command handles pillars, countries, eras and Shorts. Stories, people, proverbs, phrases, facts and the schedule are added to it in the phases that build their screens (2 to 4). The schema for all of them exists now.
- **`daily_schedule.short_id`.** Added, because the story of the day can be a story or a Short.
- **Reading progress and saves.** `reading_progress` has `position` (0 to 1) and `block_id`; `saves` has `block_id` for saved quotes. Phase 2 can still adjust these before any real project has the migration.
- **Local preview kit.** `packages/content-tools/dev/` can seed a local Postgres with three placeholder Shorts and serve them, so the app runs without Supabase or R2. It refuses to run against anything but a local database.
- **Env file.** One `.env.local` at the repo root serves both the app and the scripts.
