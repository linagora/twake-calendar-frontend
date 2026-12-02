# Decisions

Decisions taken on twake-calendar-frontend, all its workspaces included, oldest first. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-23, [Architecture] One decisions log at the repo root

- Decision: the repository keeps a single `docs/decisions.md` at its root for every package, and an entry names the packages it covers in its Scope line; packages keep no log of their own.
- Decided by: Crash-- (CTO), following [JF-Cozy's review of linagora/twake-ui#262](https://github.com/linagora/twake-ui/pull/262#discussion_r4663460487)
- Why: a decision often spans packages, and the `twake-decisions` skill looks up `docs/decisions.md` at the root.
- Scope: the whole repository, every package.

## 2026-11-23, [Architecture] One decisions log per package

- Decision: Replaces the decision of 2026-11-23, "One decisions log at the repo root". Each package keeps its own `docs/decisions.md` and the repo root has none; a decision that touches several packages goes in the log of the main one, the others named in its Scope line.
- Decided by: Crash-- (CTO), [review comment on linagora/twake-ui#262](https://github.com/linagora/twake-ui/pull/262#discussion_r4664895803)
- Why: one log per package keeps merge conflicts inside a package.
- Scope: the whole repository, packages `apps/private`, `apps/public` and `common`.

## 2026-11-24, [Infra] A fork pull request runs no code before a linagora member vouches for its head commit

- Decision: replaces the fork check of the PR image deploy, which let any fork run its tests and was approved by a comment tied to no commit: the Jenkinsfile starts with an `Authorize fork` stage: a pull request from a fork runs nothing of its own (build, tests, scripts, post actions) unless the fork owner is a linagora member, or a member approved its head commit, submitted a review "Build this please" on it, or commented "Build this please <sha>" with its full id. No credential is bound at pipeline level; `github` and `dockerHub` are bound only around the steps that use them (`withGithubCredential`, `withDockerHubLogin` with a throwaway Docker config). The block holding these helpers is the same in the Jenkinsfiles of twake-contacts-frontend, twake-calendar-frontend, twake-calendar-side-service, webadmin-proxy, tmail-flutter, esn-sabre, tmail-backend and twake-mail-admin, and is changed in all of them.
- Decided by: Benoit Tellier, after the twake-qa security review of twake-calendar-side-service (SEV-1, 2026-11-23); the pipeline of twake-contacts-frontend is the model.
- Why: the agents are persistent and shared, so code of a pull request that runs before the check can read a credential bound later in the same build, or leave a process behind for a later one. A review is tied to a commit by GitHub, unlike a comment, so a commit pushed after the approval is not built until a member reviews it again.
- Scope: `Jenkinsfile` (packages `apps/private`, `apps/public` and `common`).

## 2026-11-24, [UX] A recurring search result previews a loaded occurrence

- Decision: when the occurrences of a series are already in the store, so that the series is not stored under its plain uid, clicking its search result opens the preview of the loaded occurrence that starts with the result, or else of the earliest loaded one. The `getEvent` reducer keeps storing nothing under the plain uid of such a series.
- Decided by: proposed in the fix of [#2204](https://github.com/linagora/twake-calendar-frontend/issues/2204), one of the two fixes suggested by Eriikah in the issue; open to review.
- Why: the fix stays in the search results and leaves the store as the grid reads it since #492, where an entry under the plain uid next to the occurrences could be shown as one more event; the grid already previews occurrences by their key.
- Scope: `common`, search results on desktop and mobile.

## 2026-11-24, [UX] Hovering an event shows its details

- Decision: hovering an event of the day, week or month grid, or giving it the keyboard focus, shows after 500 ms a preview with its full title, its date and time, its calendar (colour and name), its location and the first four lines of its description as plain text. A private event of someone else's calendar shows no location and no description, as in the event preview. Screens without hover show nothing, pressing the event closes the preview, and a dragged or resized event shows none.
- Decided by: Crash-- (CTO), [#2208](https://github.com/linagora/twake-calendar-frontend/pull/2208)
- Why: with several calendars shown side by side the events are too narrow to read their title.
- Scope: desktop, package `common` (event chip of the calendar grid); the list view keeps its rows.

## 2026-11-24, [Architecture] Decisions log at the root for an app

- Decision: Replaces the decision of 2026-11-23, "One decisions log per package". The app keeps one `docs/decisions.md` at the repo root for all its workspaces (`apps/private`, `apps/public`, `common`); only a library monorepo, whose packages are published on their own, keeps one log per package.
- Decided by: Crash-- (CTO), comment on [linagora/twake-contacts-frontend#688](https://github.com/linagora/twake-contacts-frontend/pull/688), 2026-11-24
- Why: the workspaces of an app ship together as one product, so its decisions belong in one log.
- Scope: the whole repository.

## 2026-11-25, [UI] The Italian options menus put the name after a colon

- Decision: the Italian name of the options menu of a calendar, booking link or event is "Opzioni: %{name}", like the Russian one, instead of "Opzioni di %{name}".
- Decided by: Benoit Tellier, [#2215](https://github.com/linagora/twake-calendar-frontend/issues/2215)
- Why: the name is free text and often starts with an article ("Il mio calendario", the default calendar), which "di" would have to contract with ("del mio calendario"); a colon reads well whatever the name.
- Scope: `common/src/locales/it.json`.

## 2026-11-25, [Tech] An event whose UID is `__proto__` is rejected when it is read

- Decision: `parseCalendarEvent` throws on `UID:__proto__`, so the readers skip and report that event like any unreadable one. The stores keep their plain objects keyed by UID; the other events of the load are stored as before.
- Decided by: claude, applying the short-term remediation of the twake-qa security review of 2026-11-25 (SEV-1, [#2214](https://github.com/linagora/twake-calendar-frontend/issues/2214)); to be confirmed in the review of the pull request.
- Why: Immer turns a write under `__proto__` into a prototype change and throws, which dropped every event of the load and failed every later one. Anyone could cause this with one invitation. Every server read goes through `parseCalendarEvent`, so one check covers the 7 writes keyed by UID. Moving every `events` map to `Object.create(null)` would mean changing each place that creates one, and a missed one would bring the bug back. Such an event cannot be shown in the web UI: it has to be removed through CalDAV.
- Scope: `common/src/features/Events/utils/parseCalendarEvent.ts`.

## 2026-11-25, [UX] The preview warns of a SENT-BY outside the domain of the organizer

- Decision: when the `SENT-BY` of the organizer is an address of another domain than the organizer, or has no domain, the event preview shows a warning notice right under the date, naming the sender, the organizer and the organizer's address, and the expanded participant list shows the `Sent by` line in warning color with an icon, marked external, not the organizer. A `SENT-BY` of the organizer's domain (an assistant) keeps the discreet caption. Domains are compared exactly, case-insensitively: a subdomain counts as another domain.
- Decided by: chibenwa in [#2223](https://github.com/linagora/twake-calendar-frontend/issues/2223), with mockups.
- Why: Twake Mail lets a user add an invitation whose mail was not sent by its organizer (linagora/tmail-backend#3162) and records the actual sender as `SENT-BY`; once in the calendar the mail and its warning banner are gone, so the preview is the only place left to tell the user, and a grey caption behind *Show more* looked the same for a legit assistant and an outsider.
- Scope: `common`, `apps/public`, event preview.
## 2026-11-25, [Tech] The schedule finds the first row of each day from one index per event store

- Decision: the schedule rows no longer scan and sort every event of FullCalendar to know whether they draw the day indicator. A map from each day to its first event is built in one pass over `calendar.getEvents()`, with the order of `sortEventsByDateTime`, and cached per FullCalendar event store (`getCurrentData().eventStore`) and time zone. The rows read it.
- Decided by: proposed in the fix of [#2220](https://github.com/linagora/twake-calendar-frontend/issues/2220), a variant of option A of the issue by Eriikah; open to review.
- Why: the old per-row scan was quadratic, and opening the schedule of a busy week blocked the main thread for 5.5 s. FullCalendar replaces its event store whenever its events change, so the store tells when the index is stale. The rows keep comparing FullCalendar occurrences, as before, and do not need to match them against the inputs of the grid. Without the store, the index is built again for each row, which still costs one pass and no sort.
- Scope: `common`, schedule (list) view on desktop and mobile.

## 2026-11-27, [Tech] The schedule index only covers the days in view

- Decision: the index of the first row of each day only lists the days of the displayed range (`calendar.view.activeStart` to `activeEnd`). Each event is clipped to that range before its days are enumerated, and the cache is kept per event store, time zone and displayed range.
- Decided by: proposed in the fix of [#2237](https://github.com/linagora/twake-calendar-frontend/issues/2237), following the remediation of the issue; open to review.
- Why: the server does not bound the span of an event. Enumerating every day of an invitation from year 1 to 9999 froze the tab of each attendee showing the schedule. Only days in view have rows, so the work is now bounded by the view and not by the data.
- Scope: `common/src/components/Event/EventChip/scheduleFirstRows.ts`.

## 2026-11-25, [UI] The Drive picker skeleton comes from @linagora/twake-app-skeleton

- Decision: the Drive picker dialog shows `DrivePickerSkeleton` of `@linagora/twake-app-skeleton/drive` until the intent is ready, in place of the local `PickerSkeleton`.
- Decided by: Crash-- (CTO), 2026-11-25.
- Why: the apps that open the Drive picker show the same skeleton while it loads; one shared component keeps them alike ([linagora/twake-libs#79](https://github.com/linagora/twake-libs/pull/79)).
- Scope: `common/src/features/Tdrive/components/TdrivePickerDialog.tsx`.

## 2026-11-27, [Tech] The apps load the `.u-*` utility classes of @linagora/twake-css

- Decision: the private and public apps import `@linagora/twake-css/dist/utils.css` in their entry (`index.tsx`), so components can style themselves with the `.u-*` utility classes (for example `u-bdrs-6`, `u-fz-small`). `vars.css` is not imported: `TwakeMuiThemeProvider` emits the `--twake-*` variables those classes read.
- Decided by: Camille Moussu, 2026-11-27, while restyling the sidebar create button ([#1287](https://github.com/linagora/twake-calendar-frontend/issues/1287)).
- Why: the classes were used but had no effect, because the stylesheet was a dependency that no entry imported. These are the shared Twake utilities that replace those of cozy-ui.
- Scope: `apps/private` and `apps/public`, desktop and mobile.

## 2026-11-28, [Tech] An organizer or SENT-BY address that is not a plain local-part@domain has no domain

- Decision: when the preview compares the domains of the `SENT-BY` and of the organizer (decision of 2026-11-25, "The preview warns of a SENT-BY outside the domain of the organizer"), each address is first percent-decoded (RFC 6068), then an address holding `?`, `#` or `%`, or not exactly one `@` with a non-empty local part and domain, has no domain, so the sender counts as external; so does an address whose escapes are malformed. `mailto:alice%2Bops@example.com` thus has the domain `example.com`.
- Decided by: claude, applying the remediation of the twake-qa security review of 2026-11-28 (SEV-1, [#2241](https://github.com/linagora/twake-calendar-frontend/issues/2241)); to be confirmed in the review of the pull request.
- Why: Twake Mail reads the ORGANIZER as a mailto URI and drops its hfields, so `ceo@company.example?x=@evil.example` is `ceo@company.example` for it, while the domain after the last `@` was `evil.example`, the domain of the sender, and the warning disappeared. Refusing such an address is simpler than reproducing the parsing of the backend. It can flag a valid address, for instance a local part quoted with `@` or `%` in it, or a double escape: the warning is then shown for a sender of the same domain, which is the safe side of the mistake. Decoding first keeps the common encoded addresses, such as plus-addressing written `%2B`, out of these false positives.
- Scope: `common/src/utils/normalizeIdentity.ts`, event preview of `common` and `apps/public`.

## 2026-12-01, [Tech] The UID lookup stores a series master as its first occurrence

- Decision: the `getEventByUid` lookup (snackbar "Show" after a save, `/events/<uid>` deep links, the embed route) no longer stores a series master (RRULE, no RECURRENCE-ID) under its bare uid. It stores it as the first occurrence of the series, under the key the period loader gives that occurrence (`<uid>/<instant>`, see `occurrenceKey`) and with that RECURRENCE-ID, and returns it first so a deep link to the series opens it. When the first occurrence is excluded (EXDATE) or overridden, the master is left out and the override, if any, stays, returned first in its place. Canceled events are returned last: a deep link to a series whose first occurrence is canceled opens its next returned occurrence rather than the canceled one the grid hides; the link is refused only when the series itself (its master) is canceled, so the "Show" of a save in such a series still works. An EXDATE is compared in the timezone of the master, as the event model keeps no TZID per EXDATE and the app writes them in that timezone.
- Decided by: claude, fixing [#2247](https://github.com/linagora/twake-calendar-frontend/issues/2247); to be confirmed in the review of the pull request.
- Why: the period loader stores no master, only expanded occurrences (#1862), so a master under its bare uid was drawn a second time over the first occurrence until a reload. Under the same key, the occurrence of the expanded REPORT replaces it, and the open preview keeps its event. Hiding masters in the grid instead would reach every path that writes into the store (local updates after an edit, `getEvent` of the search), a wider change than the lookup at fault.
- Scope: `common/src/features/Calendars/services/getEventByUidAsync.ts` (packages `common`, `apps/private`, `apps/public`).

## 2026-12-01, [UI] A pale calendar color is darkened keeping its hue

- Decision: on a light background, a calendar color with less than 3:1 contrast to the background is shown, in the calendar checkboxes and the borders of the outlined event chips, as the same hue with a saturation of at least 55 % and the lightness lowered just until it reaches 3:1, instead of its dark pair (the color darkened by 60 %). Where the calendar color is text, the titles and start times of the outlined event chips and of the booking link chips, the same rule targets 4.5:1, and on a dark background the color is lightened to 4.5:1 instead of 3:1. A gray stays gray, and the five default colors keep their hand-picked dark pair.
- Decided by: Camille Moussu, after a user report that the shared calendars could no longer be told apart by their checkbox since [#1851](https://github.com/linagora/twake-calendar-frontend/pull/1851); the text target follows the review of [#2255](https://github.com/linagora/twake-calendar-frontend/pull/2255).
- Why: darkening by 60 % gives about 7:1 where a UI component needs 3:1 (WCAG 1.4.11), and turns every pastel into a near-identical gray-brown. Lowering the lightness only as far as needed, with enough saturation, keeps each calendar recognizable and accessible. Text needs 4.5:1 (WCAG 1.4.3), so the same color stopping at 3:1 would make the titles harder to read than before.
- Scope: `getBestColor` and `common/src/utils/colorContrast.ts` of `common`, calendar list of `apps/private`, event chips and booking link chips of `common`.

## 2026-12-02, [Tech] A stored VTIMEZONE too costly to expand reads as UTC

- Decision: before a custom VTIMEZONE of a calendar object is given to ical.js (`withStoredTimezones`), the changes of offset it expands to are estimated up to the year 2200 (`vtimezoneExpansionCost`): one per observance without RRULE, one per RDATE value, and for an RRULE an upper bound of its occurrences from its DTSTART, bounded by UNTIL and COUNT. A rule with a frequency below DAILY or a BYHOUR, BYMINUTE or BYSECOND part costs Infinity. The zones of one object share a budget of 20,000 changes; a zone that does not fit is not registered, so its TZID reads as UTC, like a zone ical.js cannot expand. Reading an instant expands the zone up to 2200 at most, and an instant after that reads with the offsets of 2200.
- Decided by: claude, applying the remediation of the twake-qa security review of 2026-12-02 (SEV-1, [#2257](https://github.com/linagora/twake-calendar-frontend/issues/2257)); to be confirmed in the review of the pull request.
- Why: the organizer of an invitation writes its VTIMEZONEs, and ical.js expands their rules on the main thread with no limit: `FREQ=SECONDLY` from 1601 hung, then crashed, the tab of each attendee who opened the event. A zone of Outlook (two yearly observances from 1601) costs about 1,200 changes; ical.js expands about 50,000 a second, so the budget bounds the work at well under a second.
- Scope: `common/src/utils/timezone.ts`, `common/src/utils/vtimezoneExpansionCost.ts`, every reader of a stored event in `common`, `apps/private` and `apps/public`.
  
## 2026-12-02, [Product] Settings link to application accounts

- Decision: the Settings tab shows a "Use your calendar in other apps" section, under "Calendar and events", when the platform enables `settings.applicative-accounts.enabled`. "Connect an app" opens in a new tab the page set by `settings.applicative-accounts.url`, or else the creation page of Settings (`#/app-accounts/new`). "Copy CalDAV address" copies `DAV_BASE_URL`, the bare host the user guide gives. The section does not depend on the home banner of the mockup ("Your calendar on your phone"), which is a decision of its own.
- Decided by: Julien Ficheux, in the plan of task 13 of [linagora/cozy-settings#925](https://github.com/linagora/cozy-settings/issues/925); the banner is its sub-task 13.1.
- Why: the section needs no product decision, while the banner depends on its dismissal rules (what "Later" and the close button do, per device or per account).
- Scope: desktop and mobile, settings page (`common/src/features/Settings`).
