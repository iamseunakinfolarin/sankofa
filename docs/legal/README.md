# Legal drafts

**These are drafts. No lawyer has reviewed them. Do not publish them or link to them from the app until one has.**

- `privacy-policy.md` and `terms.md` are written from what the app actually does, as listed in `docs/store/data-collected.md`. If the code changes what is collected, change all three together.
- `{{app}}` stands for the app's name and `{{site}}` for the share site's address. They are filled in when the pages are published, so the name stays in one setting.
- Anything in [square brackets] is a fact only Prime Sphere or its lawyer can supply.

## Questions for the lawyer

1. **The company.** Which legal entity runs the app, where is it registered, and what is its address? Which country's law governs the terms, and which courts?
2. **The age line.** The app treats under 13 as a child everywhere. In several European countries the age for consenting to data use is 14, 15 or 16. Should the age screen use the reader's country, or a single higher age?
3. **Kid-safe mode.** The app collects nothing from a child and keeps no identifier for them. Is that enough without verifiable parental consent in the US (COPPA), the UK (the Children's Code) and the EU? Does the UK code require anything more of a general-audience app that children may use?
4. **The hidden session.** A reader aged 13 or over who has not signed in gets a random id with no email, used to count free Shorts and record which link brought them. Is the legal basis in section 5 of the policy right? Does it need consent in the EU or UK rather than legitimate interest?
5. **Attribution.** On Android the app reads the Play Store's install referrer. Does that need consent under the EU and UK rules on reading information from a device?
6. **The parental gate.** The brief wants purchases for under-13s behind a parental gate. The app currently offers no purchase at all in kid-safe mode. What must a gate do to count, so it can be built?
7. **The grown-up check** for changing the age answer is a multiplication sum. Is that acceptable, or must it be stronger?
8. **Nigeria and other African countries.** Much of the audience is in the diaspora, but the content is African. Does Nigeria's Data Protection Act, or another country's law, apply, and does it change anything here?
9. **Living people.** Stories about living people are limited to the documented public record and get a legal read before publishing. Should the terms say anything about corrections or complaints from a person named in a story?
10. **Retention.** Hidden ids that are never used again are currently kept without limit. What period should they be deleted after? The policy says 12 months, which the code does not do yet.
11. **Subscriptions.** Are the renewal, cancellation and refund terms in section 4 of the terms enough for the US auto-renewal laws and the EU and UK consumer rules, including the 14-day withdrawal right?
12. **Sources and accuracy.** Is the "history, not advice" wording in the terms enough?

## What must change in the code before the drafts are true

- **Deleting unused hidden ids** after the period the policy names (question 10). Not built.
- **Sentry must be set to not store IP addresses.** A project setting, not code.
- **A contact address** for privacy requests must exist and be read.
