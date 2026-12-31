# Phase 4 plan: Today

Status: approved 31 December 2026 with all five recommendations, and built. Section 9 lists what changed during the build.

From the brief: "Daily schedule, the five-card ritual, streaks, daily reminder, favorite language."
Done when: "A full week of scheduled sample content shows the right cards each day, with fallbacks."

## 1. Where Phases 1 to 3 stand

All three are built and in pull requests 1, 2 and 3. None is done by the brief's measure.

- Sankofa's database has the full schema and no content.
- There is no R2 bucket, so no real video, image or audio has been loaded.
- Nothing has been checked on an iPhone or an Android phone.

Phase 4 builds on the Phase 3 branch.

## 2. What gets built

### The Today tab

Five cards for the day, in this order:

1. **Story of the day.** One story or one Short. Opens the reader or the player.
2. **Proverb of the day.** Original, translation, meaning and the story behind it, as on the proverb page.
3. **Phrase of the day.** The phrase, the "Say it" button, the word-for-word translation and when to use it.
4. **Great African.** Portrait, name and the one-line summary, opening the full profile.
5. **Did you know.** The fact, its source and its story link.

- **Reveal.** Cards open one at a time with a tap. Once opened they stay open for the rest of the day. This is remembered on the device.
- **The day** is the reader's own calendar day, not the server's.
- **Offline.** Today's cards are kept on the device once loaded, like everything else.
- **A missing kind is skipped.** If there is no published fact at all, the day has four cards and no gap.

### The schedule and its fallback

- A schedule row names the picks for one date. Any slot can be left empty.
- **Fallback.** An empty slot, or a day with no row, is filled by rotation: the published items of that kind take turns by date, so the pick is the same for everyone and does not repeat until the list runs out. An unpublished pick is treated as empty.
- **Phrase rotation.** With no scheduled phrase, the language changes by weekday, cycling through the languages that have published phrases.
- The app gets the whole day in one read. The picking happens in the database, so Phase 6 can limit free users to "today's only" without trusting the app.

### Streak

- A count of days in a row the app was opened, and the total days opened.
- Shown small on Today and in Profile. No warnings, no "you lost your streak", no nagging.
- Kept on the device for now (see section 4).

### Daily reminder

- One optional reminder, off by default. The reader turns it on in Profile and picks a time.
- It is scheduled by the phone itself. Nothing is sent to a server and no identifier is created.
- The wording never changes ("Today's story, proverb and phrase are ready"), so it reveals nothing about the reader.

### Favorite language

- Chosen in Profile from the languages that have phrases. Kept on the device for now.
- See decision 2 for what it changes.

### Content tools

- `content:ingest` reads `schedule/<year>-<month>.json`: one entry per date, naming items by slug.
- It refuses a date that names something that does not exist, or names both a story and a Short.
- `content:check` already lists unscheduled days in the next 30. It will also list scheduled items that are still unpublished, since those would silently fall back.

## 3. Schema changes

One new migration. It adds a rule, a function and a view. Nothing is removed or renamed, so it carries little risk.

| Change | Why |
| --- | --- |
| Rule on `daily_schedule`: a story or a Short, not both | The story of the day is one thing. |
| Function that returns the five picks for a date, with fallbacks | One place decides the day, for every reader. |
| View of the days a reader may see (yesterday to tomorrow) | The app reads its own calendar day in one request. Tomorrow is included so readers ahead of the server's clock are covered. |

The existing `daily_opens` and `profiles.favorite_language_id` stay unused until Phase 5.

## 4. Left out on purpose

- **Streak and favorite language on the account.** There are no accounts until Phase 5, and the app creates no identifier before the age screen. Both live on the device, and Phase 5 moves them to the account for readers aged 13 and over. A reader who reinstalls before then starts again.
- **Reminders sent from a server.** Not needed for one fixed daily reminder.
- **Free limits.** Phase 6.
- **Share images.** Phase 6.
- **Looking back at earlier days.** Today shows today. The archives already hold everything.

## 5. Sample content

A week of schedule rows over the placeholder items, with deliberate holes: one day with no row, one day missing its phrase, one day naming an unpublished item. Those prove the fallbacks.

## 6. How it will be checked

- **Tests** against a throwaway database: each of seven days returns the scheduled picks; the three kinds of hole fall back correctly; rotation does not repeat early; phrase languages rotate by weekday; a reader cannot see beyond tomorrow.
- **The real database:** the migration is applied, then read with the public key.
- **Browser, phone-sized:** the clock is moved through seven days and each day's five cards are compared with the schedule; cards stay open after a reload and close again the next day; the streak counts consecutive days and resets after a gap; favorite language takes effect; Today reads offline.
- **iOS and Android bundles** compile.
- **Phones:** the reminder can only be proved on real phones. It needs to be seen arriving on an iPhone and an Android phone. Still waiting on the R2 bucket for content.

## 7. Decisions for you

Each has my recommendation first.

1. **Open the app on Today?** I recommend yes, from this phase. The brief says the app opens on Shorts "until Today exists". It is one config value, so it can be switched back.
2. **What does a favorite language change?** I recommend: the phrase card shows the day's phrase in the favorite language when one is published for that rotation, with the scheduled phrase one tap below it ("Also today: Igbo"). The brief says "see first", so nothing is hidden. The simpler alternative is that it only reorders the phrases archive.
3. **May the reminder be offered before the age screen exists?** I recommend yes. It is set on the phone, sends nothing anywhere and creates no identifier, so it collects no data from a child. If you would rather wait, the switch stays hidden until Phase 5.
4. **Reminder default time.** I recommend 8:00 in the morning, the reader's time, changeable.
5. **Does breaking a streak show anything?** I recommend no. The count quietly starts again at 1, and the total days opened never goes down.

## 8. What I need from you

- **Approval of this plan**, with any changes to the five decisions.
- **Sample content**, still: the items from Phases 1 to 3, and one week of picks.
- **The R2 bucket**, still.
- **Two phones for the reminder check**, when you are ready: one iPhone and one Android phone with Expo Go.

## 9. What changed during the build

- **Any card can be opened next.** Each tap opens one card, but the reader chooses the order. Forcing the order added a rule with no benefit.
- **Phrase rotation is by day, not by weekday name.** With no scheduled phrase, the language changes every day through the languages that have phrases. With four languages that is a different cycle from the seven-day week, so "Yoruba every Monday" needs schedule entries.
- **The reminder time moves in half-hour steps** with two buttons, instead of a clock picker.
- **The reminder is not offered in the web demo.** A browser tab cannot schedule one.
- **The demo carries a year of days.** A reader of the real database can only see yesterday to tomorrow. The static demo cannot follow the clock, so its file lists each day's picks up to the end of 2027.
- **A phone whose date is badly wrong** gets the server's own today rather than an empty screen.
- **The reminder's notification library** warns in Expo Go on Android that push messages are unavailable. The app does not use push, so the warning is expected.
