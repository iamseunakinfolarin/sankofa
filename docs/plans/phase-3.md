# Phase 3 plan: Proverbs, phrases, Great Africans, facts

Status: approved 31 December 2026 with all five recommendations, and built. Section 9 lists what changed during the build.

From the brief: "Their screens, phrase audio playback, archives."
Done when: "Sample phrases play audio, proverbs show as text, and a Great African page gathers all linked stories."

## 1. Where Phases 1 and 2 stand

Both are built and in pull requests 1 and 2. Neither is done by the brief's measure.

- Sankofa's database now exists and has the schema. It holds no content.
- There is no R2 bucket, so no real video, image or audio has been loaded.
- Nothing has been checked on an iPhone or an Android phone.

Phase 3 builds on the Phase 2 branch. All three phases get their phone check once the bucket exists.

## 2. What gets built

### Proverbs

- A proverb page: the proverb in its original language, the English translation, what it means, and the short story behind it.
- The people and language it comes from are always credited.
- Text only. The page leaves a place for a "Listen" button, shown only when a native-speaker reading exists.
- An archive: all proverbs, with a filter by language.

### Phrases

- A phrase page: the phrase, pronunciation audio, the literal translation, when you would use it, and a "Say it" replay button.
- The speaker's credit is shown under the audio.
- An archive: all phrases, with a filter by language. A phrase can be played from the list.
- Audio is kept on the device after its first play, so a phrase you have heard plays again offline.

### Great Africans

- A library of portrait cards.
- A person page: portrait with its credit, dates, country, a short profile, sources, and every story and Short linked to that person.
- People named on a story become tappable and open this page.

### Did you know

- A fact card: one short fact, its source, and a link to its story.
- A list of all facts.

### Shared

- Save a proverb, phrase or fact. Saved items join stories and quotes in Profile, on the device only.
- Share as text with the permanent link. Share images are Phase 6.
- Everything opened is kept for offline reading, as stories are.
- A story page now also lists its linked proverbs.

### Where these screens live for now

The Today tab arrives in Phase 4 and Explore in Phase 5. Until then the Explore tab holds a plain index with four rows: Proverbs, Phrases, Great Africans, Did you know. Phase 5 replaces it.

### Content tools

`content:ingest` learns four more kinds, in the layout the brief gives:

- `proverbs/<slug>.json`
- `phrases/<slug>.json` with its audio file beside it
- `facts.json`
- `people.json`, extended with a portrait, its credit and a profile

A story's header can now name proverbs.

## 3. Schema changes

The first migration is applied to the real project and is frozen. Phase 3 adds a second migration. It only adds things, so it carries little risk.

| Change | Why |
| --- | --- |
| `people.profile` (text) | The short profile on a Great African page. `summary` stays as the one-line version for cards. |
| `people.is_featured` (yes or no) | Separates a Great African from a person who is only named in a story. Only featured people appear in the library and, later, in Today. |
| `people.needs_legal_review`, `people.legal_reviewed_at` | See decision 2. |
| `phrases.audio_ms` | Length of the recording, for the play button. |
| Minimum sources: Great African profile 1 | See decision 1. |
| Views: `proverbs_list`, `phrases_list`, `facts_list`, `people_list`, `person_page` | One read per screen, as with stories. `person_page` carries the linked stories and Shorts. |
| `story_page` gains linked proverbs | For the story screen. |

Nothing is removed or renamed.

## 4. Left out on purpose

- **Today tab and the daily schedule.** Phase 4.
- **Language rotation and a favorite language.** Phase 4 and 5.
- **Free limits** (today's only for free users). Phase 6. Until then everything published is readable.
- **Share images.** Phase 6.
- **Proverb readings.** The schema and the button are ready; no recordings are expected at launch.
- **Search.** Phase 5.
- **Languages not written in Latin letters** (Amharic, Arabic, Tifinagh). The app's fonts have been checked for Yoruba, Igbo and Hausa. Swahili needs nothing extra. Any other script needs a font check first, so the ingest will refuse text the fonts cannot draw.

## 5. Sample content

Real proverbs, phrases and profiles come from you (section 8). Until they arrive I use placeholders, clearly marked as such.

The placeholder audio is a plain test tone, never speech. A synthesized voice would break the brief's rule even in a test, so none is used.

## 6. How it will be checked

- **Tests** against a throwaway database with both migrations: ingest of each kind, running it twice, and the refusals (phrase with no audio or no speaker credit, proverb with no people credit, featured person with no portrait credit, fact with no source).
- **The real database:** the second migration is applied to Sankofa's project, then read with the public key.
- **Browser, phone-sized:** each screen, phrase audio plays and replays, a proverb shows no audio button, a person page lists its stories, saves appear in Profile, and each screen reads offline after first open.
- **iOS and Android bundles** compile.
- **Phones:** still waiting on the R2 bucket. Audio in particular must be heard on a real iPhone with the silent switch on, since that is where phrase audio most often fails.

## 7. Decisions for you

Each has my recommendation first.

1. **Does a Great African profile need a source?** I recommend yes, at least one. A profile states facts about a real person, and the brief's rule is that everything is sourced. The brief's table only names stories, Shorts and facts, so this is stricter than written.
2. **Does a profile of a living person need a legal read?** I recommend yes. The brief requires it for political history stories about living people; a profile carries the same risk and the check costs one date field. The alternative is to require it only when you flag it.
3. **Do proverbs need a source?** I recommend no fixed minimum, but a named reviewer who speaks the language. Many proverbs have no single citable source. Any sources given are shown.
4. **Phrase audio format.** I recommend one M4A (AAC) file per phrase, mono, under 15 seconds. It plays on every iPhone and Android phone without extra software. The ingest refuses anything else.
5. **Where phrase audio is stored.** I recommend the `paid/` area, as with Shorts, because the archive is for subscribers. Today's free phrase will be opened by the access check that Phase 6 builds.

## 8. What I need from you

- **Approval of this plan**, with any changes to the five decisions.
- **Sample content:** 7 proverbs, 7 phrases with recordings, 3 Great Africans with portraits and their credits, 7 facts, with sources and a reviewer.
- **Native speakers** for the Yoruba, Igbo, Hausa and Swahili recordings, and how each wants to be credited.
- **The R2 bucket**, still. Phrase audio has nowhere to live without it.

## 9. What changed during the build

- **Languages file.** Proverbs and phrases need a language, so `languages.json` is now ingested.
- **A portrait is optional.** A Great African can be published without a portrait. A portrait without a credit is refused, at ingest and by the database.
- **Proverbs must credit their people.** The database now refuses to publish a proverb with no `people_group`.
- **Facts have a list, not a page each.** A fact is one sentence with its source and story link, so a card in the list is the whole of it. Phase 4 shows the day's fact on Today.
- **Any published person has a page**, not only Great Africans, so a name on a story can always be opened. Only featured people appear in the library.
- **A third, small migration.** New views were given Supabase's default permissions as well as the intended read access. They were harmless on views, but the project's rule is explicit grants only, so a follow-up migration removes them. The rule is now written down for every later migration.
- **Offline audio.** On phones a recording is saved to the device the first time it plays. In the web demo the browser keeps its own copy instead, which the app does not control.
- **Mono is asked for, not checked.** The ingest checks that a recording is a valid `.m4a` under 15 seconds. It does not check the channel count.
