# Content format

Content is produced outside the app and arrives as folders. JSON and Markdown live in git; media files do not.

```
content/
  pillars.json
  countries.json                 (optional)
  eras.json                      (optional)
  shorts/<slug>/                 short.json, video, poster, captions.json
```

Stories, people, proverbs, phrases, facts and the schedule get their formats in the phases that build them (2 to 4). This page is updated then.

## Commands

- `npm run content:ingest -- <folder>` checks everything, uploads media, and adds or updates rows. If anything is wrong it lists every problem and changes nothing. Safe to run twice. New content stays unpublished.
- `npm run content:publish -- <slug>` publishes one item. Add `--undo` to unpublish. If two types share a slug, write `<type>:<slug>`, for example `short:mansa-musa`.
- `npm run content:check` lists anything missing a reviewer, sources or media, everything unpublished, and how many of the next 30 days have no schedule.

## Slugs

Lowercase letters, numbers and hyphens: `mansa-musa-journey-to-mecca`. A slug is permanent because it becomes the share link. The folder name must equal the slug.

## pillars.json

```json
[{ "slug": "african-history", "name": "African history", "description": "...", "sort_order": 2 }]
```

## countries.json and eras.json

```json
[{ "code": "NG", "name": "Nigeria" }]
```

```json
[{ "slug": "medieval", "name": "Medieval", "start_year": 500, "end_year": 1500 }]
```

Country codes are two capital letters (ISO 3166).

## shorts/<slug>/short.json

```json
{
  "slug": "mansa-musa-journey-to-mecca",
  "title": "Mansa Musa's Journey to Mecca",
  "description": "Shown with the sources. Up to 600 characters.",
  "pillar": "african-history",
  "story": "mansa-musa",
  "is_dramatized": true,
  "sort_order": 1,
  "video": "video.mp4",
  "poster": "poster.jpg",
  "captions": "captions.json",
  "tags": { "countries": ["ML"], "eras": ["medieval"] },
  "sources": [
    { "title": "Book or article title", "author": "Name", "publisher": "Publisher", "year": 1973, "url": "https://..." }
  ],
  "review": { "reviewed_by": "Full name of the reviewer", "reviewed_at": "2026-12-28" }
}
```

| Field | Rule |
| --- | --- |
| `pillar` | A slug from `pillars.json` |
| `story` | Optional. The slug of the story this Short is based on; that story must already be ingested |
| `is_dramatized` | `true` when the Short uses reconstructed scenes or voices. The app then shows "A dramatized retelling" |
| `sort_order` | Position in the feed, lowest first |
| `sources` | At least one. Only `title` is required in each |
| `review` | Required. A real person's name and the date they signed off |

### Video

- MP4, H.264 video, AAC audio, 720 by 1280 (9:16), about 1.8 Mbps, 60 to 120 seconds.
- **Fast start is required** so playback begins before the download finishes. With ffmpeg: `-movflags +faststart`. Ingest refuses files without it.
- No burned-in captions. The app draws captions itself.

### Poster

A 9:16 image (`.jpg`, `.png` or `.webp`), shown until the video's first frame arrives.

### captions.json

```json
{
  "version": 1,
  "language": "en",
  "cues": [
    { "start_ms": 0, "end_ms": 2400, "text": "In 1324, a king left Mali." },
    { "start_ms": 2500, "end_ms": 5200, "text": "He carried so much gold that prices fell in Cairo." }
  ]
}
```

- Times are whole milliseconds. Each cue ends after it starts, cues are in order and do not overlap.
- The last cue must end before the video does.
- Keep a cue to about two lines on a phone (roughly 60 characters).

## Where media ends up

Ingest names each file with a short hash of its contents:

```
paid/shorts/<slug>/video.<hash>.mp4
public/shorts/<slug>/poster.<hash>.jpg
public/shorts/<slug>/captions.<hash>.json
```

The same file always gets the same name, so nothing is uploaded twice. A changed file gets a new name, so phones never show a stale copy.

## People (`people.json`)

A list at the top of the content folder. Stories tag people by slug.

```json
[
  { "slug": "funmilayo-ransome-kuti", "name": "Funmilayo Ransome-Kuti", "born": "1900", "died": "1978",
    "is_living": false, "country": "NG", "summary": "One or two sentences.",
    "review": { "reviewed_by": "Name of reviewer", "reviewed_at": "2026-12-28" } }
]
```

`is_living` is required. A story that tags a living person must set `needs_legal_review: true`, and it cannot be published until `legal_reviewed_at` is filled in. Portraits and full profiles arrive in Phase 3.

## Collections and stories

```
collections/
  first-republic/
    collection.json
    cover.jpg
    independence-day.md
    the-first-coup.md
    lagos-1960.jpg
```

### `collection.json`

```json
{
  "slug": "first-republic",
  "title": "Nigeria's First Republic (1960 to 1966)",
  "description": "Up to 600 characters.",
  "pillar": "nigerian-political-history",
  "cover": { "file": "cover.jpg", "credit": "Photo: National Archives, public domain" },
  "stories": ["independence-day", "the-first-coup"],
  "review": { "reviewed_by": "Name of reviewer", "reviewed_at": "2026-12-28" }
}
```

- `slug` must match the folder name.
- `stories` is the reading order. Each entry is a file in the folder, without `.md`. A story file that is not listed is refused, and so is a listed story with no file.
- The first story in the list is free; the rest are for subscribers. A story can override this with `is_free` in its header.
- `cover` is optional. Its `credit` says where the image came from and its licence, or that it is an illustration.

### A story file

The file name is the story's slug (`independence-day.md`). It starts with a header between two `---` lines, then the story.

```markdown
---
title: Independence Day, 1960
summary: One or two sentences shown in lists. Up to 300 characters.
tags:
  countries: [NG]
  eras: [independence]
  people: [nnamdi-azikiwe]
images:
  - file: lagos-1960.jpg
    alt: Crowds at the Lagos racecourse at night
    caption: Lagos, 1 October 1960.
    kind: photo
    credit: "Photo: National Archives UK, Open Government Licence"
sources:
  - title: A History of Nigeria
    author: Toyin Falola and Matthew Heaton
    publisher: Cambridge University Press
    year: 2008
  - title: Nigeria Since Independence
    author: Example Author
    year: 1990
review:
  reviewed_by: Name of reviewer
  reviewed_at: '2026-12-28'
---

The first paragraph. Paragraphs are separated by a blank line.

## A heading inside the story

A paragraph with *italic* and **bold** words.

> A quotation, set apart from the text.

![](lagos-1960.jpg)

The last paragraph.
```

Rules the ingest enforces:

- At least **two sources**, a named reviewer and a review date.
- Every image used in the story is described under `images`, and every image described is used.
- `kind` is `photo` or `illustration`. A photo needs a `credit` with its source and licence. An illustration is labeled "Illustration" in the app and is never shown as a photograph.
- `alt` describes the image for readers who cannot see it.
- The title goes in the header. Inside the story use `## ` for headings; `# ` is refused, and so is HTML.
- Optional header fields: `pillar` (defaults to the collection's), `is_free`, `needs_legal_review`, `legal_reviewed_at`.

### Paragraph ids are permanent

Saved quotes and reading positions point at a paragraph's id, so editing a story must not renumber it. The ingest keeps ids across edits: a paragraph whose text is unchanged keeps its id wherever it moves, and an edited paragraph keeps its id when it still sits next to the same neighbour. A new paragraph gets a number that story has never used. Authors do not write ids.

### Publishing a collection

Publish the stories first, then the collection (a collection with no published story cannot be published). Several items can be named in one command:

```
npm run content:publish -- story:independence-day story:the-first-coup collection:first-republic
```

People tagged in a story only show in the app once they are published too (`person:<slug>`).
