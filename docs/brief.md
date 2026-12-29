Cross check this:# Sankofa app brief

For Claude Code. Owner: Seun Akinfolarin. Written 24 December 2026.

The app is called **Sankofa** (an Akan idea: go back and fetch what you need from the past to move forward). Keep the name in one config value and never hard-code it, so branding can still change.

This is the first app from **Prime Sphere**, a family of small subscription apps built with Claude Code and promoted through Sahara Reporters' audience. It is a separate brand: nothing in the app says Sahara Reporters. At least five Prime Sphere apps are planned for 2027, so this app is also the engine the others will reuse (section 3).

It follows the format of the Bible Shorts app brief (stories to read, short videos, a daily ritual), with African history and culture in place of Scripture.

## Contents

1. What we're building
2. Who it's for
3. Built as a reusable engine
4. Product rules that never bend
5. The app at a glance
6. Stories
7. Shorts
8. Daily
9. The five content pillars
10. Free and paid
11. Growth from Sahara traffic
12. Content model and schema
13. Content pipeline
14. Stack
15. Environment variables
16. Phases
17. How to work
18. Setup before Phase 1
19. What Seun still owes
20. Decisions and open assumptions

## 1. What we're building

A mobile app that helps young Nigerians and Africans in the diaspora get to know the continent, a few minutes a day. Three kinds of content:

- **Stories.** Short written stories to read, grouped into collections the way books group chapters. Each takes 3 to 5 minutes. Example: "The Night Nigeria Became a Republic", "Mansa Musa's Journey to Mecca".
- **Shorts.** Vertical videos of about 60 to 120 seconds, each based on a story. A narrator tells it over illustrations, archival-style art, maps and music.
- **Daily.** One small thing every day: a story of the day, a proverb, a phrase in an African language, a "Great African" and a short fact. This is the habit that keeps people coming back.

Content is organized into five pillars (section 9): Nigerian political history, African history, African proverbs, Great Africans, and Phrase a day.

**The objective:** a young Nigerian born or raised in London, Houston or Toronto opens the app daily and, over months, comes to know the continent's history, people, languages and wisdom.

## 2. Who it's for

- **Primary:** young Nigerians in the diaspora, roughly 16 to 35, mainly in the US, UK and Canada. Many grew up abroad and know little Nigerian or African history.
- **Secondary:** other young Africans in the diaspora, and diaspora parents who want their children to learn.
- **Payer:** the diaspora user or their parent, paying in USD through the app stores.

Tone: confident, warm and modern, like a good documentary channel. Proud of the continent but honest about its history. Not a children's app, and not a textbook.

English at launch. Phrase a day teaches Yoruba, Igbo, Hausa, Swahili and more, but the interface is English. Nothing in the schema may assume one language.

**Age:** the app is for all ages, including children under 13 (confirmed by Seun). That brings legal duties that shape the build:

- **Children's privacy law** (COPPA in the US, the Age Appropriate Design Code in the UK, and similar rules elsewhere) limits what data can be collected from under-13s without verifiable parental consent.
- **Age screen at first launch.** Ask for age in a neutral way. Under-13 users get a kid-safe mode: no account, no personal data, no third-party analytics or attribution, and no in-app purchase without a parental gate.
- **Purchases go through a parent.** Under-13 users subscribe only behind a parental gate, or through the parent's store account and family sharing.
- **Store rules.** Apple and Google have extra rules for apps used by children (for example, limits on third-party analytics and links out of the app). Decide in the Phase 1 plan whether to list in the Kids category or as a general app with a kid-safe mode, and why.
- **Get a legal check** of the age approach and privacy policy before Phase 6. Do not build tracking or accounts for children on assumptions.

## 3. Built as a reusable engine

Prime Sphere will launch at least five apps in 2027, all in the same "stories, shorts, daily" shape. Build this app so the next one is mostly new content and new branding, not new code.

- **Monorepo.** A shared engine package (player, reader, daily feed, paywall, content ingest, analytics) and an `apps/sankofa` app that supplies config, theme and content.
- **Everything app-specific is config:** name, icon, colors, fonts, content pillars, free limits, prices, store product IDs, share-card design.
- **Content pillars are data**, not code. A new app defines its own pillars in config and content.
- **One Supabase project per app**, or one shared project with an `app_id` on every table. Choose in the Phase 1 plan and explain why. This is a costly decision to change later.

The test of success: the second Prime Sphere app should be buildable by copying `apps/sankofa`, changing config and loading new content, with no engine changes.

## 4. Product rules that never bend

- **Every story is factual and sourced.** Each story lists at least two sources. Nothing is published without a named reviewer and review date.
- **History is told honestly.** Contested events (the civil war, coups, disputed elections) present the documented facts and, where historians disagree, say so. The app does not take sides in current party politics.
- **Living people:** stick to the documented public record. No allegations that are not established fact. Political history stories about living people get an extra legal read before publishing.
- **No live AI in the app.** No language-model, speech-synthesis or transcription call from the app or its backend. Content can be drafted with AI tools during production, but every word and recording is reviewed by a person before it ships, and the app only plays finished files.
- **Languages are voiced by native speakers.** Phrase a day pronunciations, and proverb readings when they are added, are recorded by real native speakers, never synthesized voices.
- **Children's data is protected.** Under-13 users never have personal data collected or tracked without verifiable parental consent (section 2).
- **Every Short is labeled** "A dramatized retelling" when it uses reconstructed scenes or voices, and shows its sources in the description.
- **Images are honest.** Illustrations and generated art are never presented as real photographs. Real archival photos carry their source and licence.
- **No comments, no user-generated content** in version 1. Nothing to moderate.

## 5. The app at a glance

Four tabs, plus a profile button in the header:

| Tab | What it is | Phase |
| --- | --- | --- |
| Today | Today's story, proverb, phrase, Great African and fact | 4 |
| Shorts | The vertical video player. The app opens here until Today exists | 1 |
| Stories | The reading library, by pillar and collection | 2 |
| Explore | Browse by pillar, country, era and person | 5 |

Profile holds saved items, streak, subscription, settings, privacy and terms.

Design: load the `frontend-design` skill and present one design direction in the Phase 1 plan. Shorts is dark and cinematic. Stories and Today are light and typographic, with a strong serif for story text. Use a palette and patterns that feel African and contemporary without cliché. No flags-and-safari stereotypes.

## 6. Stories

The reading experience, modeled on the Bible reader in the Bible Shorts brief.

- **Collections** group stories in order, like books and chapters. Examples: "Nigeria's First Republic (1960 to 1966)", "Empires of West Africa", "Women Who Shaped Africa".
- **A story page:** title, pillar, era and country tags, reading time, the story text, any images with captions, and a "Sources" section at the end.
- Text size control, a progress rail, and "Next story" at the end.
- Tap a paragraph to save or share a quote.
- **Linked content:** a story shows its related Short, people, places and proverbs; tapping opens them.
- Stories are cached on the device after first read so they work offline.

## 7. Shorts

- Full-width 9:16 video. Swipe up for next, down for previous.
- Captions rendered by the app from `captions.json`, not burned in.
- Tap to pause, a thin progress bar, mute, captions on or off, like, save and share.
- Under the video: title, pillar, and a "Read the full story" button that opens the linked story.
- At the end: the dramatization label where it applies, the sources, then "Next short".
- The next Short preloads so a swipe plays at once.

## 8. Daily

The Today tab is the daily ritual. Each day shows five cards:

1. **Story of the day:** one story or Short, featured.
2. **Proverb of the day:** the proverb in its original language, the English translation, what it means, and the short story behind it. Text only at launch; a native-speaker reading is added later, so leave room for an audio button.
3. **Phrase of the day:** one phrase in an African language, with pronunciation audio, a literal translation, when you would use it, and a "Say it" replay button.
4. **Great African:** a portrait card and a short profile, linking to their full story.
5. **Did you know:** one short fact, linking to a story.

- Cards are revealed one at a time with a tap, then stay open for the day.
- A streak count of days opened, shown without pressure. One optional daily reminder notification.
- Daily picks come from a schedule table, with a sensible fallback when a day has no entry.
- **Phrase a day rotates languages** across the week (for example Yoruba Monday, Igbo Tuesday, Hausa Wednesday, Swahili Thursday, then others), and a user can pick a favorite language to see first.

## 9. The five content pillars

| Pillar | What it covers | Formats | Notes |
| --- | --- | --- | --- |
| Nigerian political history | Independence, the republics, coups, the civil war, military rule, return to democracy, key elections and leaders | Stories, Shorts, facts | The deepest pillar. Extra review for contested events and living people |
| African history | Ancient kingdoms and empires, trade, colonialism, independence movements across the continent | Stories, Shorts, facts | Cover all regions, not only West Africa |
| African proverbs | Proverbs from many peoples and languages, with meaning and story | Daily cards, short stories; text only at launch, audio later | Credit the people and language each comes from |
| Great Africans | Leaders, scientists, artists, athletes, entrepreneurs, past and present | Profiles, Stories, Shorts | Balance eras, regions and genders |
| Phrase a day | Everyday phrases in Yoruba, Igbo, Hausa, Swahili and more | Daily cards with audio | Native speaker recordings only |

Launch content target, before release: at least 60 stories, 30 Shorts, 90 days of proverbs, 90 days of phrases, 30 Great Africans and 90 facts. That gives three months of daily content with no repeats while production continues.

## 10. Free and paid

| | Free | Subscriber |
| --- | --- | --- |
| Today | All five daily cards | All five daily cards |
| Stories | The first story of every collection, plus the story of the day | Everything |
| Shorts | 3 a day | Unlimited |
| Proverbs and phrases archive | Today's only | Full archive (phrases with audio) |
| Great Africans | Today's only | Full library |
| Save and share | Yes | Yes |

- Price: **$4.99 a month**, with an annual option at about **$39.99**. Final prices are config values.
- A free trial of 7 days on the annual plan.
- No account needed to read or watch. Use an anonymous session from first launch. An account (email, Apple or Google sign-in) is required only to subscribe or restore.
- Subscriptions through RevenueCat. The server decides access, never a client flag.
- Free limits are counted on the server, so reinstalling does not reset them.

## 11. Growth from Sahara traffic

The whole point is to turn Sahara Reporters' diaspora audience into paying subscribers. Build for that from day one.

- **Share links and web previews.** Every story, Short, proverb and Great African has a permanent share link that opens a light web page with a preview and an "Open in app" or "Get the app" button. These pages are what Sahara posts and social posts link to.
- **Attribution.** Every link carries a campaign source (for example `source=sahara-web`, `sahara-youtube`, `sahara-facebook`). Record the source on install and on subscription, so we can see which Sahara channel produces paying users.
- **Share cards.** Sharing produces an image (a proverb, a quote, a phrase) with the app name small at the bottom, sized for Instagram, WhatsApp and X.
- **Conversion tracking.** Track: link opened, app installed, first story read, day-7 return, trial started, subscribed. These numbers are the app's report card.
- **No tracking in kid-safe mode.** Attribution and analytics apply only to users 13 and over. Under-13 users are counted, at most, as anonymous totals.

## 12. Content model and schema

Supabase Postgres. Row level security on every table. Published content is readable by anyone; everything else is private to its owner or the server.

**Taxonomy**

| Table | Key fields | Notes |
| --- | --- | --- |
| `pillars` | id, slug, name, description, sort_order | Data, not an enum |
| `countries` | id, code, name | |
| `eras` | id, slug, name, start_year, end_year | |
| `languages` | id, code, name | For proverbs and phrases |
| `people` | id, slug, name, born, died, country_id, summary, portrait_key, portrait_credit | Great Africans and people in stories |

**Content**

| Table | Key fields | Notes |
| --- | --- | --- |
| `collections` | id, slug, title, description, pillar_id, cover_key, sort_order, is_published | |
| `stories` | id, slug, collection_id, pillar_id, title, body, reading_minutes, sort_order, is_free, reviewed_by, reviewed_at, legal_reviewed_at, is_published, published_at | `body` is structured text (headings, paragraphs, images) |
| `shorts` | id, slug, story_id, pillar_id, title, description, is_dramatized, duration_ms, video_key, poster_key, captions_key, is_published | |
| `proverbs` | id, slug, language_id, original_text, translation, meaning, story_text, audio_key, people_group, is_published | `audio_key` stays empty at launch; readings are added later |
| `phrases` | id, slug, language_id, original_text, literal_translation, usage_note, audio_key, speaker_credit, is_published | |
| `facts` | id, slug, pillar_id, text, story_id, is_published | |
| `sources` | id, title, author, publisher, year, url | |
| `content_sources` | item_type, item_id, source_id | Every story, Short and fact needs at least one |
| `content_tags` | item_type, item_id, tag_type, tag_id | Links items to countries, eras and people |
| `daily_schedule` | date, story_id, proverb_id, phrase_id, person_id, fact_id | One row per day |

**People and access**

| Table | Key fields | Notes |
| --- | --- | --- |
| `profiles` | user_id, age_band, favorite_language_id, created_at | `age_band` is `under_13` or `13_plus`; under-13 profiles hold no personal data |
| `reading_progress` | user_id, story_id, position, completed_at | |
| `watch_progress` | user_id, short_id, position_ms, completed_at | |
| `saves` | user_id, item_type, item_id, created_at | |
| `likes` | user_id, item_type, item_id, created_at | |
| `usage_events` | id, user_id, kind, item_id, occurred_at | Drives free limits |
| `daily_opens` | user_id, date | Streaks |
| `attribution` | user_id, source, campaign, first_seen_at | From share links |
| `subscriptions` | user_id, product_id, is_active, expires_at, updated_at | Written only by the RevenueCat webhook |
| `access_grants` | id, user_id, source, starts_at, ends_at | The one table every access check reads |

Decisions that are costly to change later. Get them right in the first migration:

- **Engine and app are separate** (section 3), and the `app_id` or one-project-per-app decision is made in Phase 1.
- **Pillars, countries, eras, languages and people are tables.** New pillars and new apps are rows, not code.
- **Sources are required data.** Publishing fails if an item has no source or no reviewer.
- **Content links through join tables** (`content_tags`, `content_sources`) so a person or country page can gather everything about them.
- **Access is a grant, not a subscription flag**, so promotions, gifts or partner access can be added later without a rewrite.
- **Media columns store keys, not full URLs.** Paid media is served through short-lived signed URLs after a grant check.
- **Captions and text are data, not pixels**, for other languages, larger text and screen readers.
- **Text is translation-ready:** choose a `locale` column or a translations table in the Phase 1 plan and say why.
- **Slugs are permanent.** They become share links.

## 13. Content pipeline

No CMS in version 1. Content is produced outside the app and arrives as folders.

```
content/
  pillars.json
  people/<slug>/              person.json, portrait
  collections/<slug>/
    collection.json
    stories/<story-slug>/     story.md, story.json (sources, tags, reviewer)
  shorts/<slug>/              short.json, video, poster, captions.json
  proverbs/<slug>.json        with audio
  phrases/<slug>.json         with audio
  facts.json
  schedule/<year>-<month>.json
```

Commands:

- `npm run content:ingest -- <folder>` validates every manifest with Zod (including the source and reviewer rules), uploads media to Cloudflare R2 under stable keys, and upserts rows and joins. Safe to run twice. Leaves content unpublished.
- `npm run content:publish -- <slug>` publishes it.
- `npm run content:check` lists anything missing sources, reviewers, audio or schedule days in the next 30 days.

Keep media out of git. Keep JSON and Markdown in git. Record final formats in `docs/content-format.md`.

Production (outside the app, for Seun and Dotun's team): scripts drafted with AI help, fact-checked against sources, reviewed and signed off; Shorts produced from the story with narration and visuals; phrases and proverbs recorded by native speakers.

## 14. Stack

Seun's defaults. Use them unless there is a blocking reason, and say so in the plan.

- Expo, React Native, TypeScript in strict mode, Expo Router. iOS and Android from one codebase.
- A monorepo (for example pnpm workspaces or Turborepo) holding the engine and the app.
- Supabase for Postgres, auth, row level security and edge functions.
- Cloudflare R2 for video, audio and images, behind a custom domain.
- RevenueCat for subscriptions.
- EAS for builds and store submission.
- A small Next.js site on Vercel for share-link web previews (Phase 6).

Check every library against its current documentation before choosing it, and name the library and version in the phase plan that needs it.

Performance bar, on a mid-range phone on a slow connection: the first Short plays within about two seconds; the next one is preloaded; a cached story opens instantly.

## 15. Environment variables

Exact names. Do not rename them or add variants.

| Name | Where | Value |
| --- | --- | --- |
| `EXPO_PUBLIC_APP_NAME` | App | Display name: "Sankofa" |
| `EXPO_PUBLIC_SUPABASE_URL` | App | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | App | The `sb_publishable_...` key |
| `EXPO_PUBLIC_MEDIA_BASE_URL` | App | https:// plus the R2 custom domain |
| `EXPO_PUBLIC_SHARE_BASE_URL` | App | Base URL of the share-link web site |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` | App | RevenueCat public iOS key |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | App | RevenueCat public Android key |
| `SUPABASE_URL` | Scripts and functions only | Project URL |
| `SUPABASE_SECRET_KEY` | Scripts and functions only | The `sb_secret_...` key |
| `R2_ACCOUNT_ID` | Scripts and functions only | Cloudflare account id |
| `R2_ACCESS_KEY_ID` | Scripts and functions only | R2 token id |
| `R2_SECRET_ACCESS_KEY` | Scripts and functions only | R2 token secret |
| `R2_BUCKET` | Scripts and functions only | Bucket name |
| `REVENUECAT_WEBHOOK_SECRET` | Functions only | The webhook's shared secret |

Anything prefixed `EXPO_PUBLIC_` ships inside the app and is public; no secret may carry that prefix. Keep secrets in `.env.local` (gitignored) and in EAS, Supabase and Vercel secrets. Commit `.env.example` with every name and no values. Never ask Seun to paste a key into chat.

## 16. Phases

One phase at a time. Each starts with a plan Seun approves and ends with a push to GitHub.

| Phase | What gets built | Done when |
| --- | --- | --- |
| 1. Foundation and Shorts | Monorepo, engine and app split, design direction, full schema, ingest command, four-tab shell, Shorts playing sample content with app-rendered captions | Three sample Shorts are ingested with one command and play from R2 on an iPhone and an Android phone |
| 2. Stories | Collections, the reader, sources section, offline cache, linked content, save and share quotes | A sample collection reads offline after first open, and each story shows its sources and linked Short |
| 3. Proverbs, phrases, Great Africans, facts | Their screens, phrase audio playback, archives | Sample phrases play audio, proverbs show as text, and a Great African page gathers all linked stories |
| 4. Today | Daily schedule, the five-card ritual, streaks, daily reminder, favorite language | A full week of scheduled sample content shows the right cards each day, with fallbacks |
| 5. Explore, accounts, progress, age screen | Browse by pillar, country, era and person; age screen and kid-safe mode; optional sign-in for 13 and over; saves and progress that follow the user | Progress and saves survive a restart and appear on a second phone; an under-13 session creates no account and sends no tracking |
| 6. Subscription and growth | RevenueCat, paywall, trial, webhook, `access_grants`, signed URLs, server-side free limits, share-link web previews, attribution, share cards | A sandbox purchase unlocks paid content; a share link opens the web preview and records its source on install |
| 7. Launch | Store listings, icons, privacy and terms, crash reporting, analytics funnel, accessibility and speed pass, TestFlight and Play internal testing | Both builds are with testers, with no placeholders and three months of content loaded |

Target: launch in **Q1 2027**. Phases 1 to 5 need no store accounts, so content production and business setup can run alongside them.

Later, not now: quizzes and badges, audio versions of stories, more languages for the interface, family plans, and the second Prime Sphere app on the same engine.

## 17. How to work

- **Plan first.** Before writing application code in a phase, write `docs/plans/phase-N.md` and wait for Seun's approval. List what you will build, libraries and versions, schema changes, anything you want to change in this brief, and what you need from Seun.
- **Flag schema risk early,** before any migration that would be costly to change.
- **Lean over complete.** If it is not in the phase, leave it out and note it for later.
- **Make recommendations.** State assumptions and choose. Group questions into one list.
- **Verify on real devices or simulators.** Passing type checks is not "done".
- **Push to GitHub as the last step of every phase.** Commit, push the branch to `iamseunakinfolarin/sankofa-app`, open a pull request and paste the link. Work left only on this computer counts as not done.
- **Project skills in `.claude/skills/` win** over global or plugin skills that do the same job.
- Write a `CLAUDE.md` in Phase 1 recording the rules in section 4, the env var names, the engine and app split, and how to run, ingest and build.

## 18. Setup before Phase 1

For Seun:

1. Create a private GitHub repo named `sankofa-app` under `iamseunakinfolarin`.
2. Create a Supabase project and a Cloudflare R2 bucket with a custom domain.
3. Put the values into `.env.local` using the names in section 15.
4. Have an iOS simulator or iPhone development build, and an Android phone or emulator.
5. RevenueCat, Apple Developer and Google Play accounts are needed from Phase 6. Register them under the Prime Sphere name, not Sahara Reporters.

## 19. What Seun still owes

| What | Details | Needed by |
| --- | --- | --- |
| Name checks | Confirm "Sankofa" (or a variant) is available in both stores, as a trademark, as a domain and on social handles; the word is widely used | Before Phase 7 |
| Sample content | 3 Shorts, 1 collection of 5 stories, 7 proverbs, 7 phrases, 3 Great Africans, 7 facts, with sources | Phase 1 to 4 |
| Narrator | Voice and style for Shorts narration | Phase 1 |
| Native speakers | Recorders for Yoruba, Igbo, Hausa and Swahili phrases (proverb readings later) | Phase 3 |
| Legal check on children | Review of the under-13 approach, parental gate and privacy policy | Before Phase 6 |
| Review process | Who fact-checks and signs off, and who does the legal read for political history | Before any content is published |
| Launch content | The section 9 target: 60 stories, 30 Shorts, 90 days of daily content | Phase 7 |
| Store accounts | Apple Developer and Google Play, under Prime Sphere | Phase 6 |
| Prices | Confirm $4.99 monthly and the annual price | Phase 6 |
| Legal text | Privacy policy and terms, including children under 13 | Phase 7 |

## 20. Decisions and open assumptions

**Confirmed by Seun**

- Prime Sphere is a separate brand from Sahara Reporters, promoted through Sahara's audience.
- The audience is young Nigerians in the diaspora; the goal is to get them well acquainted with the continent.
- Bible Shorts style: stories in text, then Shorts, then daily stories.
- Five pillars: Nigerian political history, African history, African proverbs, Great Africans, Phrase a day.
- Pricing in USD for the diaspora, around $5 a month. Launch in Q1 2027.
- Seun builds the app with Claude Code.
- This is the first of five Prime Sphere apps planned for 2027, and it holds all five content pillars.
- The app is named Sankofa. Branding is decided later.
- Proverbs are text only for now; readings come later.
- Children under 13 can use the app.

**Chosen by Claude without asking. Change any of them before the phase that builds it.**

1. Repo and folder names use `sankofa`.
2. Four tabs: Today, Shorts, Stories, Explore.
3. Under-13 users get a kid-safe mode with no account, no personal data, no tracking and purchases only behind a parental gate.
4. The free and paid split in section 10, a 7-day trial on the annual plan, and an annual price of about $39.99.
5. No live AI in the app; AI-assisted drafting allowed in production with human review.
6. Native-speaker recordings only for languages.
7. At least two sources and a named reviewer for every story; an extra legal read for political history involving living people.
8. A monorepo engine designed for reuse by the next Prime Sphere apps.
9. Launch content target in section 9.
10. Share-link web previews and attribution from Sahara channels built in Phase 6.