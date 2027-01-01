# What the app collects

The facts behind Apple's privacy labels, Google's data safety form and the privacy policy. Written from what the code does. Update it in the same change as any code that collects something new.

## Readers under 13 (kid-safe mode)

Nothing. No account, no session, no identifier, no analytics, no crash reports, no attribution, no purchases, no links out of the app. The phone keeps the age group (`under_13`), saves, reading positions and settings, and none of it leaves the phone. Content is fetched with the app's public key, the same for every reader.

The servers that deliver content (Supabase, Cloudflare, and Vercel for the share site) see the IP address of every request, as any internet service does. The app does not record it against a reader. This is true for every reader, including children, and the privacy policy says so.

## Readers aged 13 and over

| What | When | Linked to the reader | Why | Shared with |
| --- | --- | --- | --- | --- |
| A random id with no email (the hidden session) | First open, if anonymous sign-ins are on | Only to that random id | Counting free Shorts | Supabase (our database host) |
| Email address | Only if they sign in | Yes | The account | Supabase |
| Apple or Google account id and email | Only if they sign in that way | Yes | The account | Supabase, and Apple or Google |
| Age group (`13_plus`), never the year of birth | Sign-in | Yes | To keep accounts to 13 and over | Supabase |
| Saves, likes, saved quotes, reading and watching positions, days opened, favorite language | Signed-in readers only | Yes | Sync between phones | Supabase |
| Which Shorts were started today | Each free Short | To the id | The free daily limit | Supabase |
| The source of the link that brought them (a short label such as `sahara-web`) | First open from a link; on Android also at install | To the id | Knowing which channels work | Supabase |
| "Opened the app today" and "finished a first story" | Once a day; once ever | To the id | The conversion funnel | Supabase |
| Purchase history | On subscribing | To the account | Unlocking the subscription | RevenueCat, Apple or Google, Supabase |
| Crash reports: what broke, app version, phone model and system version | When the app crashes | No. No id, email or address is attached | Fixing crashes | Sentry |

Not collected from anyone: location, contacts, photos, microphone, advertising id, device id, browsing history, search history. There is no advertising and no data is sold. No third-party analytics.

## Share site

No cookies, nothing stored in the browser, no third-party scripts. It adds one to a daily total per page and link source. Nothing about the visitor is kept.

## Deleting data

Profile, "Delete my account" deletes the account and every row linked to it at once. Signing out clears the account's data from the phone.

## Store form answers that follow from this

- **Tracking (Apple's meaning: linking with other companies' data for advertising):** No.
- **Data linked to the reader:** email, purchases, usage data (saves, progress, the funnel events), an identifier (the account id).
- **Data not linked to the reader:** crash data.
- **Encryption:** standard HTTPS only, so the export compliance answer is "exempt".
- **Settings still to make outside the code:** in Sentry, switch on "Prevent storing of IP addresses" and leave session replay off.

## Not true yet

- The draft privacy policy says an unused hidden id is deleted after 12 months. Nothing deletes them yet.
- The drafts in `docs/legal/` have not been reviewed by a lawyer and are not published.
