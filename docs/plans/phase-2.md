# Phase 2 plan: Stories

Status: approved 30 December 2026 and built. Section 9 lists what changed during the build.

From the brief: "Collections, the reader, sources section, offline cache, linked content, save and share quotes."
Done when: "A sample collection reads offline after first open, and each story shows its sources and linked Short."

## 1. Where Phase 1 stands

Phase 1 is built and in a pull request, but it is not done. Three items stay open and do not block Phase 2:

- The migration has not been applied to a Supabase project (none exists for this app).
- No real ingest to R2 has run (no bucket yet).
- Nothing has been checked on an iPhone or an Android phone.

Phase 2 builds on the Phase 1 branch. Both phases get their phone check as soon as the services exist.

## 2. What gets built

### Stories tab (the library)

- Collections grouped by pillar, each with cover, title, description and story count.
- A collection page: its stories in order, with reading time, and a mark on stories already read.
- A "Continue reading" row at the top when a story is half read.
- Empty and offline states that say what is happening.

### The reader

- Title, pillar, era and country tags, reading time.
- Story text set in Noto Serif (already checked for Yoruba, Igbo and Hausa letters and tone marks).
- Images with captions and credits. A generated image is labeled as an illustration, never shown as a photograph.
- Text size control (four sizes, remembered on the device).
- A thin progress rail, and the reader reopens where you stopped.
- "Sources" section at the end of every story.
- "Next story" at the end, following the collection order.

### Quotes

- Tap a paragraph to select it, then Save or Share.
- Share sends the quote, the story title and the app name through the phone's share sheet. A link is added when `EXPO_PUBLIC_SHARE_BASE_URL` is set; the web preview pages behind those links are Phase 6.
- Saved quotes and saved stories are kept on the device and listed in Profile under "Saved".

### Linked content

- The story's Short appears as a card in the story; tapping plays it.
- People and places appear as tags. Their own pages arrive in Phase 3 (people) and Phase 5 (Explore), so in Phase 2 the tags are shown but do not open anything.
- Linked proverbs are stored now and shown from Phase 3, when proverbs have a screen.

### Offline

- A story is stored on the device the first time it is opened: text, sources, tags and images.
- Opening a collection also stores its list, so the collection page works offline.
- With no connection the app shows what it has and says plainly what it does not.
- The linked Short is not stored offline (video files are large). Offline, its card says it needs a connection.

### Content tools

- `content:ingest` learns collections and stories. Authors write one Markdown file per story with a short header (title, pillar, tags, sources, reviewer, linked Short). Ingest turns it into ordered blocks with permanent paragraph ids, so saved quotes keep pointing at the right paragraph after an edit.
- Reading time is worked out from the word count.
- The same refusals as Shorts: fewer than two sources, no reviewer, a missing image, or a living person without the legal read flag all stop the ingest before anything is written.
- `docs/content-format.md` gets the story and collection formats.

## 3. Schema changes (flagged before any migration)

No Supabase project exists yet, so these are edits to the first migration, not new ones. Nothing real has to be migrated.

| Change | Why |
| --- | --- |
| Move story text out of `stories` into its own table, `story_bodies` | **The one real risk.** Today anyone holding the app's public key can read the full text of every published story, paid ones included. Splitting the text into its own table lets Phase 6 lock paid text with one rule change and no data move. In Phase 2 all published text stays readable. |
| A `stories_list` view (no text) and a `story_page` read (text, sources, tags, linked Short) | The library never downloads story text it does not show, and the reader gets a story in one request. |
| Allow `proverb` as a link type in `content_tags` | The brief links stories to proverbs; the table only allows country, era and person today. |
| Publishing rule for collections | A collection cannot be published while it has no published story. |

Not changing: saves and reading progress tables. They are for signed-in sessions (Phase 5). Until the age screen exists the app creates no session, so Phase 2 keeps saves and progress on the device, as Phase 1 does for likes.

## 4. Left out on purpose

- **Paywall and locks.** Free and paid marking exists in the data (`is_free`), but nothing is locked until Phase 6. No lock icons that do nothing.
- **Saves that follow the user to another phone.** Phase 5.
- **People, places and proverb pages.** Phases 3 and 5.
- **Audio versions of stories.** Listed under "later" in the brief.
- **Search.** Not in the brief for this phase.

## 5. Sample content

The brief asks Seun for one collection of five stories with sources. Until it arrives I will use placeholder stories that are plainly marked as test text ("Test story 1"), not invented history. They exercise every block type, tone-marked text in three languages, images, sources and a linked Short. They are never published to a real project.

## 6. How it will be checked

- Tests against a throwaway database with the real migration: ingest a collection of five stories, run it twice, edit a paragraph and confirm its id is unchanged, refuse a story with one source, confirm an app user can read published stories and nothing else.
- Browser run of the web build: library, collection, reader, text size, progress restore, quote save and share, sources, linked Short, then the same with the network turned off.
- The web demo gains the sample collection, so you can try reading on your phone's browser.
- iOS and Android bundles compile.
- Still required for "done": the offline read on a real iPhone and Android phone. That needs the Supabase project and R2 bucket, the same as Phase 1.

## 7. Decisions I need

1. **Protect paid story text now by moving it to its own table?** Recommended: yes. It costs little today and avoids a data move later.
2. **Start with placeholder stories until the sample collection arrives?** Recommended: yes.
3. **Carry on with Phase 2 while Phase 1's three open items wait on Supabase, R2 and the phones?** Recommended: yes, but create the Supabase project and R2 bucket soon, because two phases now wait on the same phone check.

## 8. What I need from Seun

| What | Needed for |
| --- | --- |
| One collection of five stories, each with at least two sources and a named reviewer | Replacing the placeholders |
| A cover image for the collection, with its source and licence (or marked as an illustration) | The library |
| Supabase project and R2 bucket | The phone check for Phases 1 and 2 |
| Who reviews and signs off stories, and who does the legal read for political history | Before any real story is published |

## 9. What changed during the build

- **People.** Stories tag people, so `people.json` is ingested now with basic fields (name, dates, living or not, country). Portraits and profile pages stay in Phase 3. A tagged person shows on a story only once that person is published.
- **Living people, enforced twice.** The ingest refuses a story that tags a living person without `needs_legal_review: true`, and the database refuses to publish such a story without a legal read date, even if the flag is cleared by hand.
- **"Read the full story" on Shorts.** The brief asks for it under the video (section 7). It could not exist before stories did, so it was added here.
- **Proverb links.** The link type is in the schema. The story header does not accept proverbs yet, because proverbs cannot be ingested until Phase 3.
- **Stories outside a collection** are not supported by the ingest yet. Every story file lives in a collection folder. The schema allows a story with no collection; the story of the day (Phase 4) will decide whether that is needed.
- **Collection cover credit.** A `cover_credit` column was added so a cover always says where it came from.
- **Local preview server removed.** The static web demo replaced it, and it would have needed rewriting for stories.
- **Offline on the web demo.** Reading offline works once the page is open. A browser cannot load the site itself with no connection; that limit is the browser's, and the phone apps do not have it.
- **Paragraph ids.** An edited paragraph keeps its id when it still sits beside the same neighbour. If a paragraph and both its neighbours are rewritten in one edit, it is treated as new and a quote saved on it will no longer find it.
