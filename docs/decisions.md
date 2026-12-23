# Decisions

Decisions taken on twake-calendar-frontend, all its workspaces included, oldest first. Append only: a decision that changes gets a new entry that replaces the old one and cites it. Entry format: the `twake-decisions` skill of [linagora/twake-guidelines](https://github.com/linagora/twake-guidelines/blob/main/skills/twake-decisions/SKILL.md).

Categories: UX, UI, Product, Architecture, Infra, Tech.

## 2026-11-20, [UI] The intent pages are drawn in the page, sized by their content

- Decision: the pages of the cozy-stack intents (`CREATE` and `OPEN io.cozy.calendar.events`) draw the form or the preview in the page itself, a `main` landmark the full width of the frame, with no dialog, backdrop or card of their own, and ask the client for the height of their content with cozy-interapp's `resizeClient` when it shows and each time it changes, never once the client has its answer.
- Asked by: Clément Guyon (Twake Chat), 2026-11-20, screenshots of the « Create » dialog of Twake Chat with wide white margins. Design: Twake Chat team; a proposal to the maintainers of Twake Calendar.
- Why: the client (Twake Chat) already draws the dialog around the frame; a second dialog inside left wide empty margins, and a frame of a fixed size never fits the form.
- Scope: desktop and mobile, `common/src/features/intents/` (IntentFrame) and the embedded form of `EventModal`.

## 2026-11-20, [Architecture] The result of CREATE carries the attendees of the saved event

- Decision: the result of the intent `CREATE io.cozy.calendar.events` adds `attendees: { email, name }[]`: every attendee of the saved event, the organizer included, the resources (`CUTYPE=RESOURCE`) left out, `mailto:` stripped, `name` null when the CN is empty or is the e-mail address itself.
- Asked by: Clément Guyon (Twake Chat), 2026-11-20: the attendees on the meeting card of Twake Chat. Design: `name` null when CN = e-mail: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar (the form saves `cn = email` for the addresses Chat sends).
- Why: the card of the meeting in Twake Chat shows who is invited, as the calendar counts its participants.
- Scope: `createdEvent` (`common/src/features/intents/newEventIntent.ts`).

## 2026-11-20, [Product] Intent OPEN io.cozy.calendar.events: preview and reply

- Decision: Twake Calendar serves `OPEN io.cozy.calendar.events` with the data `{ uid, partstat? }` (`partstat` one of ACCEPTED, DECLINED, TENTATIVE): it looks the event up by its UID as the `/events/:uid` link does, sends `partstat` first through the path of the reply buttons, shows the calendar's preview in the page, and answers `{ partstat }` on close, the reply of the user then, null while they have given none or are not invited. A recurring event gets the reply for the whole series, with no « this occurrence or all » question. A user who is not an attendee sees the preview without the reply buttons. An unknown UID says `error.eventNotFound`, then cancels the intent; a lookup the server fails, or data of another shape, fails it.
- Asked by: Clément Guyon (Twake Chat), 2026-11-20: Yes / No on the meeting card for the people invited. Design of the contract: Twake Chat team; the non-attendee, recurring and wording cases: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: Twake Chat lets each invited member answer Yes / No from the card of the meeting, with the live replies of Calendar, without leaving the room.
- Scope: desktop and mobile, `common/src/features/intents/` (openEventIntent.ts, OpenEventIntentPage.tsx, IntentPage routing by action).

## 2026-11-20, [UX] The OPEN preview leaves editing to the calendar

- Decision: the preview of the intent OPEN shows the title, the date, the details with the attendees and the reply buttons (with the counter proposal), and leaves out edit, delete, duplicate and move.
- Proposed by: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: each of them opens another dialog or flow inside the frame of the client, which is there to reply to an invitation.
- Scope: OpenEventIntentPage.

## 2026-11-20, [UX] A cancelled event asked with OPEN reads as missing

- Decision: an event its organizer cancelled, asked with the intent OPEN, shows the calendar's `error.eventCanceled` and cancels the intent once the user closes the message, as an unknown UID does; only the other failures of the lookup fail the intent.
- Proposed by: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: the server answered; there is just no meeting to reply to, which is no error of the calendar.
- Scope: `failedLookup` (`common/src/features/intents/openEventIntent.ts`).

## 2026-11-20, [UX] The page waits for the reply asked with OPEN before it shows the preview

- Decision: with `partstat`, the page shows its loader until the server answered that reply, then the preview with the reply (or the calendar's error and the former reply).
- Proposed by: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: the client removes the frame once it has its answer: a close while the reply is in flight would abort it and give the client a stale reply.
- Scope: OpenEventIntentPage.

## 2026-11-20, [Product] OPEN replies to the occurrence the user is invited to

- Decision: when the event of the UID holds several VEVENTs (a series and its overrides), the intent OPEN shows, and replies to, one the user is an attendee of: the event of that UID when they are invited to it, else the first occurrence they are invited to; only when they are invited to none, the event of that UID (the preview without reply buttons). A user invited to one occurrence of a series alone, the master without them, gets the reply asked on that occurrence.
- Proposed by: Twake Chat team, OPEN specs of 2026-11-20 (f7746580, « a user invited to one occurrence of a series only »); the order of the choice: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: the master of a series organized by someone else may not list the user when they were added to one occurrence only; picking it wrote nothing and showed no reply buttons.
- Scope: `foundLookup` (`common/src/features/intents/openEventIntent.ts`).

## 2026-11-20, [UX] OPEN fails an event found outside the calendars of the user

- Decision: an event the server finds by its UID but in a calendar the user does not list (or an answer with no event the page can read) fails the intent OPEN: the page says `intents.failed` and the client gets an error, instead of `error.eventNotFound` and a cancel. This replaces, for that case, « An unknown UID says `error.eventNotFound` » of the entry « Intent OPEN io.cozy.calendar.events: preview and reply » above; a UID every home answers 404 to still reads `error.eventNotFound` and cancels.
- Proposed by: Twake Chat team, OPEN specs of 2026-11-20 (f7746580, « an event found in no calendar of the user »).
- Why: the event exists; the page cannot show it, which is a failure of the calendar, not a missing meeting the client should forget.
- Scope: `foundLookup` (`common/src/features/intents/openEventIntent.ts`): a null result of `getEventByUid`, or one with no VEVENT.

## 2026-11-20, [UX] A close of the OPEN preview waits for the reply in flight

- Decision: when the user closes the preview of the intent OPEN while a reply they clicked is in flight (and, for an occurrence, until the event is loaded again), the page answers the client once the server answered: the new reply when it confirmed it, the former one when it refused it; never the former one at once.
- Proposed by: Twake Chat team, OPEN specs of 2026-11-20 (f7746580, « a close while the reply the user clicked is in flight »); the reload of an occurrence counted in flight: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: the client removes the frame once it has its answer, which would abort the reply and leave Twake Chat with a stale one, as for the reply asked with OPEN (entry « The page waits for the reply asked with OPEN » above).
- Scope: OpenEventIntentPage (`useCloseOnceAnswered`); `AttendanceValidation` tells its new optional `onReplyingChange` when a reply starts and ends.

## 2026-11-20, [UX] The messages of an intent that cannot open fit both actions

- Decision: `intents.unavailable` and `intents.untrustedFrame` say « open Twake Calendar (directly) to continue » in every locale, instead of « to create your event »: they show for CREATE and OPEN alike. The keys stay.
- Proposed by: Twake Chat team (branch feat/chat-intents-v2), wording made neutral; to be confirmed by the maintainers of Twake Calendar.
- Why: a user who opens a meeting from Twake Chat creates nothing; « continue » names no action.
- Scope: `common/src/locales/*.json`.

## 2026-11-21, [UI] The intent pages ask the client for the width of their form

- Decision: the pages of the intents `CREATE` and `OPEN` send `resizeClient({ width: 570, height })` on every resize, and lay their content out at 570 px (`normalMaxWidth` of `ResponsiveDialog`), not stretched to the frame.
- Asked by: Clément Guyon (Twake Chat), 2026-11-21: the dialog of Twake Chat starts at 900 px and keeps what the page sends, so the form was stretched. Design: Twake Chat team; a proposal to the maintainers of Twake Calendar.
- Why: the form and the preview had that width in their own dialog of the calendar.
- Scope: `IntentFrame` (`common/src/features/intents/IntentFrame.tsx`).

## 2026-11-21, [UX] A close of the OPEN preview waits 10 s at most for the reply in flight

- Decision: the close of the preview of `OPEN` waits for a reply in flight (and the reload of an occurrence) for 10 s at most; past that, the client gets the former reply and the page closes. It replaces « never the former one at once » of the entry « A close of the OPEN preview waits for the reply in flight » for a server that does not answer.
- Proposed by: Twake Chat team, specs of 2026-11-21; to be confirmed by the maintainers of Twake Calendar.
- Why: the close button of the client is hidden (`hideCross`): a server that never answers would keep the user in the frame for good.
- Scope: OpenEventIntentPage (`useCloseOnceAnswered`).

## 2026-11-21, [Architecture] OPEN sends the reply asked only when the event is the one the card shows

- Decision: the data of `OPEN` is `{ uid, partstat?, expected?: { title, start } }`. The reply asked is sent at once only when the event found has the same title once trimmed (case counts) and the same instant as `expected.start` (any offset) as its DTSTART (master) or as the RECURRENCE-ID of an occurrence. Otherwise (mismatch, or no `expected`) nothing is written and the preview shows with no reply pressed: the click of the user writes once, and closing without a click gives the former reply (`{ partstat: null }` when none). An `expected` that is no `{ title: string, start: ISO date string }` is invalid data, which fails the intent.
- Asked by: Clément Guyon (Twake Chat), 2026-11-21, « Vérifier puis envoyer ». Design: Twake Chat team; to be confirmed by the maintainers of Twake Calendar.
- Why: the UID comes from a Chat message any room member writes: a forged card could make the user's click on another card answer another meeting they are invited to.
- Scope: `parseOpenEventData`, `foundLookup` (`openEventIntent.ts`), OpenEventIntentPage.


## 2026-11-21, [UX] OPEN says when the reply asked was not sent

- Decision: when `OPEN` came with a `partstat` that was not sent (the event found does not match `expected`, or there is no `expected`), the preview shows one info line above the reply section: « This event changed since it was shared: your answer was not sent. Choose it below. » (key `intents.replyNotSent`, translated in every locale). It is not shown when the reply was sent, nor without `partstat`, and it goes once the user clicks a reply.
- Proposed by: Twake Chat team (branch feat/chat-intents-v2), to be confirmed by the maintainers of Twake Calendar.
- Why: a renamed or moved event is the normal path, not an attack, and the reader must not believe they answered.
- Scope: OpenEventIntentPage (`EventPreviewInPage`), `common/src/locales/*.json`.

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

## 2026-12-04, [Tech] A store key that comes from search is looked up as an own property

- Decision: Completes the decision of 2026-11-25, "An event whose UID is `__proto__` is rejected when it is read". When a key the store did not produce (the UID of a search result, or the event id given to the preview) is looked up in an `events` map, the lookup uses `Object.hasOwn`: an inherited name such as `__proto__`, `constructor` or `toString` is never an event. `createEventContext` also accepts an event without `uid`.
- Decided by: claude, applying the remediation of the twake-qa security review of 2026-12-04 (SEV-1, [#2276](https://github.com/linagora/twake-calendar-frontend/issues/2276)); to be confirmed in the review of the pull request.
- Why: search results do not go through `parseCalendarEvent`, so the 2026-11-25 check did not cover them. A result with `UID:__proto__`, which anyone could send with one invitation, read `Object.prototype` as an event, and rendering its preview took down the whole application. The stores keep their plain objects; only the lookups with a foreign key change.
- Scope: `common/src/features/Search/previewEventId.ts`, `common/src/features/Search/useEventPreview.ts`, `common/src/components/EventPreview/useEventPreviewState.ts`, `common/src/features/Events/createEventContext.ts`.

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

## 2026-11-26, [Product] OPEN: what the reply asked is checked against before it is written

- Decision: the reply asked with `OPEN` is written at once only when (1) the calendar it was found in lets the user write (their own, or a delegation with write); (2) the event, read again from the server right before the write, still has the title and the start of `expected`, the occurrence picked still there and read as the server now holds it (the organizer may have renamed, moved or removed it since the lookup; otherwise nothing is written and the preview shows the « not sent » line of `intents.replyNotSent`); (3) the occurrence picked is not one its organizer cancelled: a cancelled occurrence reads as a cancelled event (`error.eventCanceled`, then cancel), as a cancelled series does. `expected.start` must be an ISO 8601 date or date-time (any offset): another shape `Date.parse` would take (« Nov 23 2026 ») is invalid data.
- Proposed by: Twake Chat team, from the CodeRabbit review of PR #2218 (2026-11-26); to be confirmed by the maintainers of Twake Calendar.
- Why: the reply must go out only on the meeting the card showed, as the user, where they may answer; and `Date.parse` reads non-ISO strings differently in each browser.
- Scope: `parseExpected`, `foundLookup` (`openEventIntent.ts`), `useAskedReply` (`useOpenEventReplies.ts`).

## 2026-11-26, [Product] OPEN replies to an occurrence alone, as the user

- Decision: when the event `OPEN` shows is an occurrence (the master of the series does not invite the user), the reply, asked or clicked, is written on that occurrence alone (its RECURRENCE-ID, the « this occurrence » path of the reply buttons), with the address of the signed-in user, never on the other occurrences they are invited to, nor as the owner of a delegated calendar. A close waits for every reload of a reply in flight (counted), and a reply the server confirmed stays the answer even when the reload fails. It makes precise « A recurring event gets the reply for the whole series » of « Intent OPEN io.cozy.calendar.events: preview and reply »: that holds when the master invites the user.
- Decision (2026-11-27, makes precise « OPEN replies to the occurrence the user is invited to » and the check of `expected`): the reply asked goes at once (1) to the occurrence whose RECURRENCE-ID is `expected.start`, when that occurrence invites the user and the master does not; (2) to the whole series when `expected.start` is the DTSTART of a master that invites the user, as before; (3) to the one occurrence that invites the user when `expected.start` is the DTSTART of a master that does not; (4) to none when several occurrences invite the user and `expected.start` is that DTSTART: the card names none of them, the preview shows and the user clicks. The read again before the write checks the same VEVENTs, and that the VEVENT the reply goes to (the master, or the occurrence picked) still lists the user and is not cancelled, nor the master of its series: otherwise nothing is written and the « not sent » line shows (the write would put back the attendees read at the lookup). Two reloads of an occurrence in flight at once (two clicks) leave the store with the reply the server confirmed last: the answer of the older reload, ending after the newer one started, is dropped, even when the newer reload fails.
- Proposed by: Twake Chat team, from the CodeRabbit review of PR #2218 (2026-11-26, rules 1 to 4 on 2026-11-27); to be confirmed by the maintainers of Twake Calendar.
- Why: the « all occurrences » path wrote every future occurrence that lists the user, and the address of the owner of a delegated calendar; the preview checked another row.
- Scope: `useReplyToOccurrence`, `useCloseOnceAnswered` (`common/src/features/intents/useOpenEventReplies.ts`), `foundLookup`, `cardCandidates` (`common/src/features/intents/openEventIntent.ts`).

## 2026-11-26, [UX] The form of CREATE drawn in the page takes dropped files

- Decision: the form of the intent `CREATE`, drawn in the page (no dialog), takes the files dropped on its fields as attachments, with the same drop zone as in its dialog; a file dropped beside it is ignored instead of the browser opening it.
- Proposed by: Twake Chat team, from the CodeRabbit review of PR #2218 (2026-11-26).
- Why: the drop zone lived in the dialog the page no longer draws.
- Scope: `EmbeddedForm` (`common/src/features/Events/EventModal.tsx`), `measureDropArea` (`FILE_DROP_FRAME`, `common/src/components/Dialog/DialogFileDrop.tsx`).

## 2026-11-27, [Product] OPEN with no match picks an occurrence that goes on

- Decision: when the event of the UID and the card match none of the occurrences the user is invited to, the intent OPEN shows the first one that is not cancelled, a cancelled one only when all are. This refines, for that case, « else the first occurrence they are invited to » of the entry « OPEN replies to the occurrence the user is invited to » (2026-11-20). A card that names a cancelled occurrence still reads as cancelled.
- Proposed by: Twake Chat team, from the CodeRabbit review of PR #2218 (2026-11-27).
- Why: the first occurrence the server returns may be cancelled while another invites the user; the page said the event was cancelled and dropped a valid invitation.
- Scope: `pickEvent` (`common/src/features/intents/openEventIntent.ts`), package `common`.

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

- Decision: before a custom VTIMEZONE of a calendar object is given to ical.js (`withStoredTimezones`), the changes of offset it expands to are estimated up to the year 2200 (`vtimezoneExpansionCost`): one per observance without RRULE, one per RDATE value, and for each RRULE an upper bound of its occurrences from its DTSTART, bounded by UNTIL and COUNT. Only the shape of the rules of real zones is priced: FREQ=YEARLY, with no BY part or with BYMONTH and BYMONTHDAY or BYDAY, that selects a day in at least one of the 14 kinds of year, with distinct values in each of these parts, each in its domain (BYMONTH 1 to 12, BYMONTHDAY ±1 to ±31, BYDAY a weekday alone or ranked ±1 to ±5), and a COUNT, when present, that is a positive integer. Any other rule, an RRULE without DTSTART, or one that cannot be read, costs Infinity (2026-12-03: ical.js steps through candidates until one passes the BY parts, with no bound, so a daily rule whose days never come, BYMONTH=2;BYMONTHDAY=30, hung the tab whatever its COUNT, and an impossible yearly one took seconds; the occurrences of a rule do not bound the steps of ical.js; a jCal object is read as written, so repeated or impossible values in these parts multiplied the search for a day, and a negative COUNT made a rule pay for another). The zones of one object share a budget of 20,000 changes; a zone that does not fit is not registered, so its TZID reads as UTC, like a zone ical.js cannot expand. Reading an instant expands the zone up to 2200 at most, and an instant after that reads with the offsets of 2200.
- Decided by: claude, applying the remediation of the twake-qa security review of 2026-12-02 (SEV-1, [#2257](https://github.com/linagora/twake-calendar-frontend/issues/2257)); to be confirmed in the review of the pull request.
- Why: the organizer of an invitation writes its VTIMEZONEs, and ical.js expands their rules on the main thread with no limit: `FREQ=SECONDLY` from 1601 hung, then crashed, the tab of each attendee who opened the event. A zone of Outlook (two yearly observances from 1601) costs about 1,200 changes; ical.js expands about 50,000 a second, so the budget bounds the work at well under a second.
- Scope: `common/src/utils/timezone.ts`, `common/src/utils/vtimezoneExpansionCost.ts`, every reader of a stored event in `common`, `apps/private` and `apps/public`.
  
## 2026-12-02, [Product] Settings link to application accounts

- Decision: the Settings tab shows a "Use your calendar in other apps" section, under "Calendar and events", when the platform enables `settings.applicative-accounts.enabled`. "Connect an app" opens in a new tab the page set by `settings.applicative-accounts.url`, or else the creation page of Settings (`#/app-accounts/new`). "Copy CalDAV address" copies `DAV_BASE_URL`, the bare host the user guide gives. The section does not depend on the home banner of the mockup ("Your calendar on your phone"), which is a decision of its own.
- Decided by: Julien Ficheux, in the plan of task 13 of [linagora/cozy-settings#925](https://github.com/linagora/cozy-settings/issues/925); the banner is its sub-task 13.1.
- Why: the section needs no product decision, while the banner depends on its dismissal rules (what "Later" and the close button do, per device or per account).
- Scope: desktop and mobile, settings page (`common/src/features/Settings`).

## 2026-12-01, [UI] The event dialogs keep the footer spacing of `ResponsiveDialog`

- Decision: the update and personal settings dialogs of an event no longer add their own side padding to the footer (`dialogPaddingStyles`, removed): like the creation dialog, their buttons line up with the edges of the fields, 32px from the dialog edges on desktop and 16px on mobile.
- Decided by: claude, fix of [#2250](https://github.com/linagora/twake-calendar-frontend/issues/2250); to be confirmed in the review of the pull request.
- Why: twake-mui already gives `DialogActions` a 32px side margin, and the padding added on top put the buttons 64px from the edges, inside the column of the fields.
- Scope: `common/src/features/Events/EventUpdateModal.tsx` and `EventSettingsUpdateModal.tsx`.
## 2026-12-01, [UX] The desktop booking page header does not write the host name

- Decision: point 1 of [#1832](https://github.com/linagora/twake-calendar-frontend/issues/1832) is not applied. The desktop header of the public booking page keeps the host's avatar alone, with the name in its tooltip; the name shows in the dialog once a slot is picked. The labels and validation timing of the booking form are applied.
- Decided by: Camille Moussu, 2026-12-01.
- Why: not stated.
- Scope: `apps/public/src/components/Booking/BookingHeader/BookingHeaderDesktop.tsx`.
  
## 2026-12-04, [Fix] A link to a recurring event keeps its series rule

- Decision: while the preview opened by `/events/:uid` shows that event, the event is read again in full (`getEvent`) whenever the store holds it without its series rule or its original zone (`needsFullRead`, shared with the click in the grid), once per store object; it stops when the preview closes or shows another event. The week load keeps replacing the stored occurrence, as before.
- Decided by: claude, fix of DEEP-12 failing on [#2269](https://github.com/linagora/twake-calendar-frontend/pull/2269); to be confirmed in the review of the pull request.
- Why: the week load (expanded REPORT, no RRULE) may land after the UID lookup and replace the occurrence: the « Recurrent Event » row showed, then went away.
- Scope: `common/src/components/Calendar/hooks/useOpenEventFromUrl.ts`, `common/src/features/Calendars/utils/needsFullRead.ts`.

## 2026-12-03, [Product] Intent PICK io.cozy.calendar.events: the choice of an event

- Decision: Twake Calendar serves `PICK io.cozy.calendar.events` (no data needed): the page lists the events of the user that are not over (one running counts), soonest first, a series once at its next occurrence, no cancelled event or occurrence, with a search field and a close button. Choosing one reads the stored event again by its UID and answers the result of `CREATE` for its master (`uid`, `start`, `end` are the master's) plus `recurrence`: null for a one-off event, else `{ rrule, exdates, overrides: [{ recurrenceId, start, end, cancelled }] }`, `rrule` is the rule as stored (every part, BYSETPOS and BYMONTHDAY included, UNTIL as RFC 5545 writes it), `exdates` and `overrides` are local times `YYYY-MM-DDTHH:mm:ss` of `timeZone` (`YYYY-MM-DD` for an all-day series), an EXDATE read in the TZID it was stored with. An all-day event answers `start` and `end` as `CREATE` does: midnight UTC, ISO date-time. Closing cancels the intent. Nothing is written to the server. `CREATE` and `OPEN` are unchanged; `recurrence` in the result of `CREATE` is not added here.
- Asked by: Clément Guyon (Twake Chat), 2026-12-03: pick an event already in the calendar, one-off or recurring, to send it to a room or associate it with it.
- Why: Twake Chat shares a meeting that already exists, and needs the rule of a series to say « Every Monday » and to show its next occurrence.
- Scope: `common/src/features/intents/` (pickEventIntent.ts, PickEventIntentPage.tsx, IntentPage routing by action), `intents.pick.title` in every locale.
- Look (2026-12-03, asked by Clément Guyon): the events are grouped under a sticky day heading (Today, Tomorrow, else weekday and date); a row has the calendar color bar, the title on two lines at most, the hours, « Recurring » for a series, « Now » for a running event and the place; the title and the search stay in view and only the list scrolls (at most 440 px, so the frame stays bounded).

## 2026-12-03, [Product] Intent PICK: what the list offers and how it fails

- Decision: the list reads the calendars the user owns (no shared, delegated or resource calendar) over the next 3 months from the start of today; the search keeps the events whose title contains the text, in any case, in the loaded list only. The page shows a loader while the events load, a message (`role="status"`) when there is no event or no match, and an error (`role="alert"`) when the list cannot be read. A chosen event that cannot be read again, or whose master is cancelled, shows an error and answers nothing; the user may choose another or close. While one choice is read, the other choices do nothing and the list is marked busy (`aria-busy`). A user invited to one occurrence only, with no stored master, gets the same error: that limit stays. The close after a failure cancels the intent: the client is never failed behind the user's back.
- Proposed by: Twake Chat team (branch feat/pick-event-intent), to be confirmed by the maintainers of Twake Calendar.
- Why: the client needs a bounded list; the rules on which calendars and how far were not stated.
- Scope: `common/src/features/intents/pickEventIntent.ts`, PickEventIntentPage.
  
## 2026-12-04, [Fix] PICK filters its list again at each choice

- Decision: choosing a row filters the list again with the clock of the click. A one-off event over by then is not read nor answered, and its row goes; a series whose shown occurrence is over still answers its master, and the list shows its next occurrence. No timer refreshes the list while nobody clicks.
- Decided by: Clément Guyon, 2026-12-04, review of [#2269](https://github.com/linagora/twake-calendar-frontend/pull/2269) (CodeRabbit).
- Why: the list was filtered once, at load; the PICK list holds events that are not over.
- Scope: `common/src/features/intents/pick/useComingEvents.ts`, `common/src/features/intents/pick/usePick.ts`.
  
## 2026-12-04, [Fix] PICK looks a UID up in every own calendar

- Decision: the pick reads the event by its UID across the user's own calendars, as `/events/:uid` does; the calendar of the chosen row is not passed.
- Decided by: Clément Guyon, 2026-12-04, review of [#2269](https://github.com/linagora/twake-calendar-frontend/pull/2269) (CodeRabbit).
- Why: the list shows own calendars only, all in the user's home, and one UID in two own calendars is not a case the app creates. Choosing the copy of one calendar means changing how the lookup picks among its items, which the `/events/:uid` link shares.
- Scope: `common/src/features/intents/pick/usePick.ts`.
  
## 2026-12-04, [UX] The visibility setting of a calendar names the calendar, not its new events

- Decision: in the Settings tab of a calendar, the visibility setting reads « Who can see this calendar: » (`calendar.newEventsVisibility`, key kept) and its buttons « Everyone » / « Private » (new keys `calendar.visibilityAll` and `calendar.visibilityPrivate`), translated in every locale, instead of « New events created will be visible to: » « All » / « You ». `common.all` and `common.you` stay in the locales.
- Decided by: Zoé Bellot, 2026-12-04, « Private » after the review of the pull request.
- Why: the setting gives or removes `{DAV:}read` on the whole calendar, so the events already in it change visibility too; the old label let users think only the next events would. « Private » rather than « Only you »: it removes only the public right; the people the calendar is shared with and the members of a team keep their access (review of [#2273](https://github.com/linagora/twake-calendar-frontend/pull/2273)).
- Scope: `common/src/components/Calendar/SettingsTab.tsx`, `common/src/locales/*.json`. Related: [#434](https://github.com/linagora/twake-calendar-frontend/issues/434), on the state of the same buttons.

## 2026-12-04, [Infra] No request of the application sends the URL of its page, nor 404s on `appList.js`

- Decision: the nginx of both images answers the pages with `Referrer-Policy: no-referrer`; answers `/appList.js` with an empty 204 when the deployment mounts none (the app grid then shows no app), never cached; and does not log a missing static asset (`log_not_found off`). The public app no longer loads `appList.js`: it has no app grid, and its e2e image no longer mounts one.
- Asked by: the security review of twake-qa, 2026-12-04, [#2281](https://github.com/linagora/twake-calendar-frontend/issues/2281).
- Why: the URL of a page carries bearer credentials (participation JWT, booking confirmation token, OIDC code and state). The masking of 2026-09-25 covers the access log only; the `/appList.js` 404 that every page load made wrote the raw Referer, so these tokens, to the error log, which the image sends to stderr. `no-referrer` rather than `same-origin`: any same-origin error would log it again, and no server the page calls reads the Referer header (the `referrer` of the side service is a query parameter).
- Scope: `nginx.conf`, `apps/public/index.html`, `e2e/docker/Dockerfile.public`.

## 2026-12-04, [Tech] Secrets are drawn from the Web Crypto API, Math.random is banned

- Decision: every random value of the frontend, meeting codes first, comes from `crypto.getRandomValues` (or `crypto.randomUUID`); the letters of a meeting code are drawn by rejection sampling so that each is equally likely. The lint config forbids `Math.random` (`no-restricted-properties`) in `apps` and `common`, tests included.
- Asked by: twake-qa security code review, finding SEV-1 of 2026-12-04 ([#2277](https://github.com/linagora/twake-calendar-frontend/issues/2277)). Design: proposal in the issue, to be confirmed by the maintainers in the review.
- Why: the code of a Meet room is the only secret that guards it, and V8's `Math.random` (xorshift128+) can be predicted from a few codes of the same tab; an attendee could then compute the rooms of the organizer's other meetings. A lint rule keeps the predictable generator from coming back.
- Scope: `common/src/utils/videoConferenceUtils.ts`, `rstack.config.mjs`.

## 2026-11-27, [Architecture] The intents page is its own app, `apps/intents`

- Decision: the cozy-stack intents page is its own workspace, `apps/intents` (entry, `rsbuild.config.ts`, `IntentsApp`), built apart from the calendar as `apps/public` is. Its build goes into the image of the calendar under `/intents` (`assetPrefix` `/intents/`): nginx and the dev server serve its `index.html` for `/intents` and every path under it, the calendar for the rest, so the `href` `/intents` of the manifest does not change and no new image or route is deployed. The calendar never imports `IntentsApp`, and the intents app never imports `App`. (2026-12-07: first a second entry of `apps/private`; moved to `apps/intents` after the review of The Manh Le and Eriikah on PR #2240.)
- Decided by: Quentin (Crash--) suggestion in the Twake Calendar room 2026-11-26 after The Manh Le's question; `apps/intents` asked by The Manh Le, seconded by Eriikah, on PR #2240 (2026-11-30)
- Why: with one entry, every opening of the calendar loaded the intents app (cozy-interapp and its client) and the intents page loaded the whole calendar; a workspace of its own keeps each page to its own code and its own build.
- Scope: `apps/intents`, `apps/private` (entry, Dockerfile), `nginx.conf`.

## 2026-12-03, [Product] A deployment can replace texts of the product

- Decision: the private, public and intents apps load an optional `i18n-overrides.js`, served next to `.env.js`, that sets `var I18N_OVERRIDES = { <lang>: { '<dotted key>': '<text>' } }`, and hand it to the `overrides` option of twake-i18n's `I18n`: each text replaces the text at that key of `common/src/locales/<lang>.json` for that language, texts may also be nested as in the locales, flattened to the same dotted keys, and a leaf that is not a string is left out with a console warning. Without the file, the product texts show. nginx serves it uncached, like `.env.js`, and answers an empty script without it, so that no 404 writes the Referer of the page to the error log (typed `application/javascript`: with `nosniff`, a browser refuses an untyped 204 and logs a console error). The product keeps one wording (« Calendriers d'équipe »); a customer's own wording (« Calendriers d'unité ») is a file of its deployment, not a key of the product.
- Decided by: Benoit Tellier, 2026-12-03, for a customer that calls its team calendars after its units.
- Why: a customer wording changes no behaviour, and a file of the deployment needs no build, no fork of the locales and no new setting per text. The merge lives in twake-i18n so that the other Twake SPAs offer the same file.
- Scope: `common/src/app/AppI18n.tsx` (the private and intents apps), `apps/public/src/App.tsx`, `public/index.html`, `apps/public/index.html`, `apps/intents/index.html`, `nginx.conf`, the Dockerfiles, `public/i18n-overrides.example.js`, README; twake-i18n (linagora/cozy-libs).
## 2026-12-04, [Tech] The stylus files keep the FullCalendar overrides and the page layout only

- Decision: the `.styl` files of the apps hold the FullCalendar overrides and the layout of the pages. A rule that styles one MUI component, or a single element of a component, lives in that component (`sx` or the `.u-*` classes of twake-css). Rules no element matches are removed: the selectors of FullCalendar v6 (FullCalendar 7 renders `div`s and only the class names `CalendarGrid` maps), the classes no component writes, and the `App.styl` files no entry imports. The global `* { margin: 0; padding: 0; box-sizing: border-box }` reset of `Menubar.styl` is removed: MUI `CssBaseline` and twake-css cover it, and the raw elements that relied on it (the period label `<p>` of the desktop and tablet menubars, the day buttons of `WeekDaySelector`) set their spacing themselves. Visually hidden text uses `@common/utils/visuallyHidden` instead of the `.visually-hidden` class.
- Decided by: Camille Moussu, 2026-12-04, [#382](https://github.com/linagora/twake-calendar-frontend/issues/382).
- Why: the global rules of the stylus files reached every screen of the bundle, overrode twake-mui, and many no longer matched anything since FullCalendar 7.
- Scope: desktop and mobile, `apps/*/src/**/*.styl` and `common/src/**/*.styl`, the components whose rules moved to their code.

## 2026-12-04, [UI] Pending: the global MenuItem and Divider rule of the calendar

- Options: keep the rule of `CustomCalendar.styl` that gives every `MenuItem` of the private app an 8px vertical padding and 14px text, and removes the margin of full-width `Divider`s; or remove it and let twake-mui style the menus (4px vertical padding with a 40px minimum height from the sm breakpoint, 8px margin around a `Divider` in a menu). Until decided, the rule stays.
- To decide: the designer, from the before/after capture of the menus sent on 2026-12-04 by Camille Moussu.
- Scope: desktop and tablet, every MUI menu of the private app, including the intents and the TwakeSpace embed; the phone action menus are bottom sheets the rule does not touch.

## 2026-12-04, [Tech] Fixed styles of layout components use the twake-css utility classes

- Decision: on `Box`, `Typography`, `Stack`, `Grid` and `Container`, a fixed style that a `.u-*` class of twake-css renders exactly (padding on the 8px scale, flex layout, position, overflow, text alignment, the sizes of the scale) is written as that class in `className`, not in `sx`. Margins stay in `sx`: parents impose them on their children from other files (`Stack` spacing, the `'& > *:not(:first-of-type)'` rule of `FieldWithLabel`), and the `!important` of the classes would beat those rules, as the visual regressions of 2026-12-07 showed on the calendar access, propose a new time and public booking dialogs. A style also stays in `sx` when it reads the theme (`color: 'text.secondary'`, `gap`), depends on a value or a breakpoint, sits next to a nested selector or a state that sets the same property, or belongs to a line clamp. Other MUI components (buttons, list items, accordions, menu items, dividers) keep their `sx`: the classes would beat their state styles (`Mui-expanded`, `Mui-selected`) and the global rules of the stylus files. The classes without `!important` (`u-flex*`, `u-pos-*`, `u-db`) go on `Box` only, since the base styles of the other components are injected after them.
- Decided by: Camille Moussu, 2026-12-04, [#382](https://github.com/linagora/twake-calendar-frontend/issues/382); margins kept in `sx` after the visual regressions of 2026-12-07.
- Why: the shared Twake utility classes replace inline style objects where they render the same thing, as in the other Twake apps.
- Scope: desktop and mobile, the components of `apps/*/src` and `common/src`. Every app entry (`apps/private`, `apps/public`, `apps/intents`) imports `@linagora/twake-css/dist/utils.css`, since the shared components rely on its classes.

## 2026-12-08, [Tech] The embed route reports the scroll of its event list to TwakeSpace

- Decision: framed by TwakeSpace, the embed route reports whether its event list has scrolled off its top (`watchScroll` of `@linagora/twake-embed` 3.8.0), so that TwakeSpace folds its header on a phone. The watched element is the one FullCalendar's list view scrolls in, the parent of `.fc-list`: the page and the layout around it have a fixed height and do not scroll. FullCalendar replaces that element when a month has no events, so it is looked up again on every change of the DOM under the calendar.
- Asked by: [#2299](https://github.com/linagora/twake-calendar-frontend/issues/2299), for the folding header of linagora/twake-space#658.
- Why: the list scrolls inside the frame, where TwakeSpace cannot see it.
- Scope: mobile, `EmbeddedCalendar` (`apps/private`), `reportListScrollToTwakeSpace` (`common/src/features/Embed/twakeSpace.ts`).

## 2026-12-08, [UI] Drive uses a wider frame while picking an event attachment

- Decision: while the Drive attachment picker is open in `CREATE io.cozy.calendar.events`, Calendar requests a 900 × 800 px frame and the picker fills the available space. When the picker closes, Calendar requests the event form's 570 px width and measured height again.
- Asked in the local review of [#2292](https://github.com/linagora/twake-calendar-frontend/issues/2292), 2026-12-08, with the private Calendar picker as the reference.
- Why: the picker needs room for the Drive tabs, file list and actions together. Its dialog can only use the area the client grants the frame.
- Scope: `IntentFrame`, `TdrivePickerDialog` and the resize messages to the intent client.

## 2026-12-08, [UI] The CREATE intent opens the date editor from the date summary

- Decision: the compact `CREATE io.cozy.calendar.events` form shows the date summary first. Clicking the summary opens Calendar's Date & Time controls. The date and times share a row when the frame has room, with All day, Repeat and timezone directly below. Narrow frames use the stacked controls.
- Asked in the local review of [#2292](https://github.com/linagora/twake-calendar-frontend/issues/2292), 2026-12-08, with the private Calendar date editor as the reference.
- Why: the summary keeps the initial form compact, and its editor follows the private Calendar layout.
- Scope: `EventPopover`, `EventFormFields` and the shared date and time controls.

## 2026-12-08, [UI] Repeat follows the date editor layout in the CREATE intent

- Decision: the Repeat panel uses the date editor's layout. When the frame has room, the panel uses compact fields and displays all seven weekday buttons on one row. Narrow frames use the stacked layout.
- Asked in the local review of [#2292](https://github.com/linagora/twake-calendar-frontend/issues/2292), 2026-12-08, with the private Calendar Repeat panel as the reference.
- Why: the intent frame is narrower than the private Calendar viewport but still has room for the compact weekday row and end options.
- Scope: `DateTimeRepeatPanel`, `RepeatEvent` and `WeekDaySelector`.

## 2026-12-08, [UI] Event inputs use compact sizing when the intent frame has room

- Decision: the CREATE intent uses the private Calendar's compact input size when its frame is at least 550 px wide. Narrow frames use the larger inputs.
- Asked in the local review of [#2292](https://github.com/linagora/twake-calendar-frontend/issues/2292), 2026-12-08, after comparing the inputs in both forms.
- Why: the 570 px frame fits the desktop inputs even though its width is below the app's desktop breakpoint.
- Scope: `EventFormFields` and `useResponsiveInputSize`. The shared hook gives an explicit stacked or inline layout precedence over the surrounding form size and the viewport fallback.

## 2026-12-08, [UI] More options keeps aligned date and time fields in the CREATE intent

- Decision: after More options, the CREATE intent shows separate start and end rows. A frame wide enough for compact inputs uses the private Calendar date and time widths and keeps All day, Repeat and timezone together. Narrow frames use the mobile layout.
- Asked in the local review of [#2292](https://github.com/linagora/twake-calendar-frontend/issues/2292), after comparing both expanded forms.
- Why: expanding the form needs separate dates without stretching them across the frame and squeezing the time fields.
- Scope: `EventDateTimeField` and `ExpandedDateTimeLayout`.

## 2026-12-10, [Product] Resources and public visibility follow the settings of the user's domain, not `env.js`

- Decision: the frontend reads the settings of the user's domain from the side service (`GET /api/domain/settings`) as it loads the user, and `HIDE_RESOURCES` and `DISABLE_PUBLIC_VISIBILITY` leave `env.js`. When `resourceSearchEnabled` is false, the Resources section of the left bar, the resource field of the event form and the resources in the search for calendars to show go away. When `calendarPublicVisibilitySettingEnabled` is false, the visibility of a calendar (Settings tab, import into a new calendar) and the « Visible to » of an event go away. New calendars then get `defaultCalendarPublicVisibility` (`read` makes them public), and the events created or edited are private, as `DISABLE_PUBLIC_VISIBILITY` made them. Settings that cannot be read leave every feature shown, as the defaults of the side service do.
- Asked by: Benoit Tellier, [#1017](https://github.com/linagora/twake-calendar-frontend/issues/1017); rezk2ll, 2026-12, on the same issue: Twake Calendar Admin writes these settings, and admins saw nothing change.
- Why: a shared (SaaS) deployment serves many domains with one `env.js`. Each domain administrator sets these in Twake Calendar Admin (« Allow users to manage Calendar public visibility setting »), and the side service applies `userSearchMode` and `defaultCalendarPublicVisibility` on its own. The calendar picker is the setting the admin label names, and the event picker is the one `DISABLE_PUBLIC_VISIBILITY` hid ([#875](https://github.com/linagora/twake-calendar-frontend/issues/875), public visibility is dangerous in B2C): one switch covers both. Without the picker, a new calendar follows the domain default rather than the `public` the picker would offer first.
- Scope: `common/src/features/User/domainSettings.ts`, the user slice and its loading (`useInitializeApp`, `LoginCallback`, `IntentsApp`), `CalendarSelection`, `CalendarModal`, `SettingsTab`, `EventFormFieldsExpanded`, `EventFormFieldsSpecific`, `useBuildInitialValues`, `TempCalendarsInput`, `MobileTempSearchInput`. Needs a side service with `GET /api/domain/settings` (2.1.4 or later). The booking appointment form keeps its own default.

## 2026-12-10, [Tech] The browser keeps only the identifiers of an unsent deletion, for a day, until logout

- Decision: a deletion waiting for its undo or for the server is saved in `localStorage` as `{ id, calId, scope, savedAt, event: { uid, URL, calId, recurrenceId, start } }`, never the whole event. At start, an entry saved more than 24 hours ago is dropped instead of sent, and an entry of the former shape is rewritten to this one. The logout of the Twake bar removes every pending deletion from the store, every `pendingEventDeletions:*` key and the `eventFormTempData_*` drafts before calling `logOut()`; a deletion still in its undo delay at logout is then not sent, even if its timer fires before the page leaves, and a save that fails after logout writes no draft back (asked by CodeRabbit on [#2307](https://github.com/linagora/twake-calendar-frontend/pull/2307)).
- Asked by: the GDPR audit of twake-qa, [#2303](https://github.com/linagora/twake-calendar-frontend/issues/2303), 2026-12-10.
- Why: the resend needs only the identifiers; the title, description, location and attendees of an event the user wanted gone stayed readable in a shared or lost browser, with no expiry (GDPR Art. 5(1)(c), 5(1)(f), 25, 32).
- Scope: `common/src/features/Events/eventDeletion.ts`, `TwakeBarHeader`.

## 2026-12-15, [UI] The page shown when the calendar cannot load uses the language of the account

- Decision: as soon as the language of the user's account is known, the calendar keeps it in `localStorage.lang`, which a language picked in Settings already writes. The « Calendar has been updated » page of `public/index.html` reads `localStorage.lang`, then the `LANG` of the deployment, else English. An account with no language writes nothing, so the language of the deployment is not pinned in the browser. A browser refusing this write (storage full or disabled) only logs it: the calendar still loads, and the page falls back to the `LANG` of the deployment (asked by CodeRabbit on [#2327](https://github.com/linagora/twake-calendar-frontend/pull/2327)).
- Asked by: twake-qa, [#2326](https://github.com/linagora/twake-calendar-frontend/issues/2326), 2026-12-15.
- Why: the calendar is shown in the language of the account, which never reached `localStorage`: after a deployment, the page came up in English, or in a language picked earlier in this browser.
- Scope: `common/src/app/AppI18n.tsx`, `public/index.html`.

## 2026-12-15, [Product] The calendar shows the High contrast theme of the common settings

- Decision: when `core.theme` is `"contrast"`, the value the Twake Workplace common settings now save for High contrast, `ColorSchemeSync` applies the light high-contrast scheme of twake-mui with `useApplyColorScheme`, and the calendar palette additions (the circle of today, the neutral buttons) also apply to that scheme. The Theme setting of the calendar offers High contrast next to Light, Dark and System and saves the same value. A value of `core.theme` the calendar does not know falls back to System. Under that scheme the circle of today is a darker orange (`#B45309`, 5:1 with its white text) instead of `#FB9E3A` (2.1:1).
- Decided by: Camille Moussu, in a Claude Code session, 2026-12-15.
- Why: the common settings and the calendar share `core.theme`; now that the common settings save `"contrast"`, the calendar must show that theme instead of falling back to System.
- Scope: desktop and mobile, `ColorSchemeSync` and Settings > General > Theme (`common/src/features/Settings`), `calendarColorSchemes` (`common/src/theme/makeCalendarOverrides.tsx`).

## 2026-12-10, [Product] Event registration links open on `/sharedEvents` and invite by email as pending

- Decision: the private event preview copies `${PUBLIC_PAGE_BASE}/sharedEvents?eventToken=<token>` for owners and write-delegated owners (reusing an existing `ADD_ATTENDEE` token without expiration when present, or creating one), except that write-delegated owners cannot copy links for `PRIVATE` (or `CONFIDENTIAL`) events and resource calendars are excluded from the preview copy action. Excal serves `/sharedEvents?eventToken=<token>` with the `Attending?` selector (Yes/No/Maybe), revealing the email input and Cancel/Confirm actions only after one of the three buttons is clicked, and displaying a post-registration toast while refreshing the participants list.
- Decided by: user choice during implementation of [#2288](https://github.com/linagora/twake-calendar-frontend/issues/2288), 2026-12-10; matching backend PR [linagora/twake-calendar-side-service#1659](https://github.com/linagora/twake-calendar-side-service/pull/1659) which adds unauthenticated attendees with `PARTSTAT=NEEDS-ACTION` and emails an invitation to confirm.
- Why: reusing a single `ADD_ATTENDEE` token avoids creating duplicate tokens on repeated copies, and `/sharedEvents` matches the Figma registration UI while using the `addAttendee` backend contract.
- Scope: desktop and mobile, `common` (event preview copy link) and `apps/public` (`/sharedEvents`).

## 2026-12-14, [Product] Shared-event registration sends the selected RSVP

- Decision: partially replaces the decision of 2026-12-10, “Event registration links open on `/sharedEvents` and invite by email as pending”. Only new attendees with addresses outside hosted domains receive the selected RSVP as `PARTSTAT` in place of `NEEDS-ACTION`. Confirming registration on `/sharedEvents` sends `participationStatus` alongside `mailAddress` to `POST /api/events/addAttendee`: Yes sends `ACCEPTED`, No sends `DECLINED`, and Maybe sends `TENTATIVE`.
- Asked during implementation of [#2288](https://github.com/linagora/twake-calendar-frontend/issues/2288), 2026-12-14.
- Why: the side service can record the selected RSVP as the attendee's `PARTSTAT`. For addresses on a hosted domain, the service keeps `NEEDS-ACTION` so the address owner can respond. The service emails an invitation in both cases. The refreshed event shows the service's stored status. [Side-service event link API](https://github.com/linagora/twake-calendar-side-service/blob/main/docs/apis/eventLink.md)
- Scope: `apps/public` shared-event registration form and API request.

## 2026-12-17, [UX] The Mail composer stays open beside the calendar

- Decision: the composer of Twake Mail opens in the `DockedDialog` of twake-mui, at the bottom right of the window, and the calendar stays usable beside it: no backdrop, no focus trap, and neither Escape nor a click beside it closes it, only its own close buttons (Mail's, which saves the draft, the skeleton's while Mail loads, the failure's). It sits under the modals of the calendar, which cover it, so "Email attendees" and the email action of an attendee card in the event preview close the preview first. A second email asked for while one is open asks "Close the email you are writing?": keep writing, or close it and write the new one, at the risk of losing the changes Mail has not yet saved as a draft. On desktop an invisible handle over the title of Mail's header moves it; on mobile it fills the screen. While Mail loads, its frame lies at the size of the dialog under the skeleton instead of being hidden. While a composer is open, the browser asks before a reload or a closed tab drops it: Calendar cannot tell what is typed in Mail's frame.
- Decided by: the PO, through Camille Moussu (front-end developer), 2026-12-14 (under the modals, the second email) and 2026-12-17 (dock it in Calendar and Contacts)
- Why: an email about an event is written while looking at the calendar; the modal of #2302 hid it. Mail lays itself out for the width of its frame when it starts, so a hidden frame would draw its phone layout under the drag handle.
- Scope: desktop and mobile, `MailComposerDialog`, `MailComposerProvider`, `ReplaceMailDialog` and `CloseOnComposeMail` of `common/src/features/MailComposer`, `EventPreviewModal`, the 7 locales.

## 2026-12-19, [Infra] The event registration token is masked in the logs like the other URL credentials

- Decision: the access log of the nginx of both images masks `eventToken=` like `jwt=` and `bookingConfirmationToken=`; the Sentry scrubber masks `eventToken=` and the path segment after `/eventTokens/`, so the `api/eventTokens/<token>` request of the public `/sharedEvents` page leaves no token in a fetch breadcrumb. The access log masks four sensitive parameters per URL (one `map` pass each); a URL that still holds an unmasked one after them is logged with its whole query string replaced by `?[Filtered]` (fail closed, asked by CodeRabbit on [#2336](https://github.com/linagora/twake-calendar-frontend/pull/2336)).
- Asked by: the security review of twake-qa, 2026-12-19, [#2335](https://github.com/linagora/twake-calendar-frontend/issues/2335).
- Why: the registration link `/sharedEvents?eventToken=<token>` grants reading the event and its attendees and inviting people on the organizer's behalf, and its token does not expire; it is a bearer credential like those the masking of 2026-09-25 and of 2026-12-04 already covers. The authenticated list `…/eventTokens` has no segment after it and stays readable.
- Scope: `nginx.conf`, `common/src/utils/scrubSensitiveData.ts`, the e2e `SecurityTest`.

## 2026-12-16, [Tech] The intents page goes to the SSO before it loads its app

- Decision: the entry of the intents page (`apps/intents/src/index.tsx`) holds only the configuration of twake-oidc and the parsing of the path. On `/intents?intent=<id>` with a redirect URI, a new document being never signed in, it calls `startLogin` at once, before any module of the app is evaluated; the app (`main.tsx`: Sentry, the store, React) is a dynamic import that boots on the callback (not prefetched: the frame leaves at once, which cuts the downloads short, and the bench measured the callback downloading them again in full), on a path that serves no intent, and when the SSO cannot be reached (the page then says `intents.failed`). `useSilentLogin` stays for a callback that ends without tokens.
- Asked by: twake-frontperf, intents `calendar-pick-event` and `calendar-new-event`, issue « boots the intents app twice, the first time only to redirect the frame to the SSO », 2026-12-16.
- Why: every opening of an intent loaded and evaluated the 4.9 MB of JavaScript of the app, rendered the theme and the loader, and only then, from an Effect, left for the SSO: at least 300 ms of the 660 ms of a cold opening, and most of the 9.4 s of a cold opening on a slow device, went to a document thrown away.
- Scope: `apps/intents/src/index.tsx`, `apps/intents/src/main.tsx`, `IntentsApp` (`hasSignInFailed`).

## 2026-12-16, [Tech] The intents page loads the page of each action on demand

- Decision: the pages of `CREATE` (the event form of the calendar) and `OPEN` (the preview) are chunks of their own (`intentPages.ts`), loaded as soon as the service has read the intent and knows its action, while the calendars of the user load: only the page of the action of the intent is downloaded and evaluated. No `React.lazy` and no `Suspense`: a lazy component suspends at its first render even when its chunk is there, and React then holds the content back behind the fallback (300 ms in React 19), which the bench measured as a CREATE form shown 800 ms late; the page renders the module once loaded, the loader until then. The page of `PICK`, a light list, stays in the page. The MUI theme `getCalendarsListAsync` computes the text colour of a calendar with is built at the first calendar with a colour, not when the module loads.
- Asked by: twake-frontperf, intents `calendar-pick-event` and `calendar-new-event`, issue « each document evaluates the whole module graph of the three intent pages in one task », 2026-12-16.
- Why: every document evaluated the three pages in the task of its boot, which the page around the frame shares (510 ms and 665 ms of blocking time per journey, budget 300 ms; the host page at 20 fps during an opening), although an opening serves one action.
- Scope: `apps/intents/src/features/IntentPage.tsx`, `common/src/features/Calendars/services/getCalendarsListAsync.ts`.

## 2026-12-16, [UI] The loaders of the intents page animate only on a long wait

- Decision: the animation of `Loading` (its lottie player and the 1.2 MB WebAssembly runtime of the player) is a lazy import, in every app. In the intents page (`LoadingAnimationDelayContext`, 800 ms) a loader shows the background and the Twake Workplace logo, and starts the animation only once the document is 800 ms old: counted from the start of the document, not from the mount of each loader, so the loaders of the sign-in, of the intent and of the list, mounted one after the other, do not wait again. The calendar and the public app keep the animation at once.
- Asked by: twake-frontperf, intents `calendar-pick-event` and `calendar-new-event`, issue « downloads the 1.2 MB dotlottie-player.wasm again in every document », 2026-12-16 (option « show the animation only when the wait is long »).
- Why: the runtime of the animation was 99.6% of the bytes of a callback document, downloaded again by each document of each opening (nginx serves it uncached under a fixed name), for a frame usable in 350 to 650 ms; on slow 4G it was still downloading, against the requests of the page, when the form showed.
- Scope: `common/src/components/Loading/`, `IntentsApp`.

## 2026-12-16, [Tech] The intents page starts the intent while the calendars load

- Decision: on the callback of the sign-in, as soon as the tokens are in, the page starts the service of the intent (`startIntentService`: the token exchange with the stack, the read of the intent, the handshake with the client), once per store, while the user and their calendars load; `useIntentService` takes the same service over. The page still shows the intent only once the user and their calendars are loaded, and a failed load still fails the intent. The events of `PICK` are read as soon as the page shows, no longer after a handshake started then.
- Asked by: twake-frontperf, intents `calendar-pick-event` and `calendar-new-event`, issues « waits for the user, their calendars and the calendar owner before it even starts the stack token exchange » and « reads the coming events only after the handshake », 2026-12-16.
- Why: the token exchange and the read of the intent need only the id token and the platform of the user, known with the userinfo; they waited for three serial requests of the calendar server (60 to 70 ms, three round trips on a slow network), and the events of `PICK` waited for them in turn.
- Scope: `apps/intents/src/features/useIntentService.ts`, `IntentsApp` (`completeIntentLogin`).

## 2026-12-16, [Tech] The intents callback exchanges the code of the SSO while the app downloads

- Decision: on `/intents/callback`, when the pending login of twake-oidc returns to an intent, the entry (`index.tsx`) reads that return path and starts `completeLogin` at once (`callbackLogin.ts`), before it imports the app; `IntentsApp` takes over that exchange (and the return path, which `completeLogin` clears) instead of starting its own after its first render. A callback for another login is left to the app, which says the page serves no intent, as before.
- Asked by: twake-frontperf, intent `calendar-pick-event`, issue « the callback exchanges the SSO code only after it has downloaded, evaluated and rendered the whole app », 2026-12-16, on this pull request.
- Why: the exchange (discovery, token, userinfo) needs twake-oidc only, which the entry holds; on a slow device its three round trips (about 650 ms) ran after the 700 kB of the app instead of during their download.
- Scope: `apps/intents/src/index.tsx`, `apps/intents/src/features/callbackLogin.ts`, `IntentsApp`.

## 2026-12-16, [Tech] The callback of the intents page lists the app in its page

- Decision: nginx serves `/intents/callback`, where the SSO comes back to, with a page of its own (`callback.html`, entry `callback.tsx`): the whole app as `<script defer>` of the page, its first module starting the exchange of the code of the SSO. `/intents` keeps its small entry, which goes to the SSO at once; it still serves the callback for a server that does not route it (and exchanges the code there while the app downloads).
- Asked by: twake-frontperf, intents `calendar-pick-event` and `calendar-new-event`, `--check` of this pull request: on a constrained device (slow 4G) the app (about 860 kB compressed) started to download only once the entry was downloaded and evaluated, and a frame opened again downloaded it in full (7.2 s and 8.1 s to usable instead of 4.6 s).
- Why: listed in the page, the app downloads from the start of the page, as the page of the calendar did before the intents page went to the SSO first. Neither the chunks loaded by the entry (a dynamic import) nor their `<link rel="preload">` in the page of the callback were reused by the next opening on that device (the bench saw them downloaded again in full), when the scripts of a page are. The exchange of the code waits for the download, as before this pull request.
- Scope: `apps/intents/rsbuild.config.ts`, `apps/intents/src/callback.tsx`, `nginx.conf`.

## 2026-12-22, [Tech] A loader whose animation cannot be loaded stays without it

- Decision: when the lazy import of the animation of `Loading` fails, the loader keeps its background and logo, and a warning is logged; the error never reaches the error boundary around the page. The animation is not asked for again in that document.
- Asked by: the review of [#2331](https://github.com/linagora/twake-calendar-frontend/pull/2331), 2026-12-22.
- Why: the lazy import added a request that can fail (a flaky network, a file gone after a deployment), and a decorative animation must not replace the page with its error.
- Scope: `common/src/components/Loading/Loading.tsx`, in every app.

## 2026-12-23, [UI] The callback page of the intents paints the logo before its scripts

- Decision: `callback.html` holds the Twake Workplace logo of the loader, inlined as a data URI, inside `#root`, with no background: it paints as soon as the page is parsed, and the app renders in its place. `index.html`, which leaves for the SSO at once, holds none. The other `load.*` figures of the callback document stay higher than on the base: it downloads the app, which the base downloaded in the document before the SSO.
- Asked by: twake-frontperf, the check of [#2331](https://github.com/linagora/twake-calendar-frontend/pull/2331#issuecomment-7983071297), 2026-12-23.
- Why: the callback document stayed blank until its deferred scripts had downloaded (first contentful paint of 5.4 s instead of 1.5 s on a constrained device, `load.cold.fcp_ms`).
- Scope: `apps/intents/rsbuild.config.ts`, `apps/intents/index.html`.

## 2026-12-23, [Tech] The callback page of the intents runs the entry before it has the app

- Decision: replaces the order of the decision of 2026-12-16, “The callback of the intents page lists the app in its page”. `callback.html` lists the scripts of the entry of `/intents`, then the whole app, with one webpack runtime for both entries. The entry, already in the cache from the document before the SSO, starts the exchange of the code and renders the app once its scripts are there; `callback.tsx` only brings them, and `callbackLoginStart.ts` is gone.
- Asked by: twake-frontperf, the check of [#2331](https://github.com/linagora/twake-calendar-frontend/pull/2331#issuecomment-7983071297), 2026-12-23 (`load.cold.api_end_ms` +108%).
- Why: the first module of the callback ran only once every script of the page had downloaded, so the exchange waited for the whole app. Run by the entry, it overlaps the download: on a local page throttled to slow 4G and a 4 times slower CPU, against a fake SSO, the token request left 2.2 s earlier. The app is still listed as scripts of the page, and a second opening downloads none of them again.
- Scope: `apps/intents/rsbuild.config.ts`, `apps/intents/src/callback.tsx`.

## 2026-12-23, [Tech] An intent whose app cannot be loaded starts again on a reload

- Decision: when the entry of the intents page started the exchange of the code of the SSO and the app then cannot be loaded, twice, it puts `/intents?intent=<id>` back in the address: a reload of the frame signs in again for the intent. The three `body` rules of the intents page are in its HTML instead of `index.styl`.
- Asked by: the review of CodeRabbit on [#2331](https://github.com/linagora/twake-calendar-frontend/pull/2331), and the check of twake-frontperf (`load.cold.css_end_ms`), 2026-12-23.
- Why: the exchange overlaps the download of the app, so the code could be spent with no app to use the tokens, and a reload of `/intents/callback` then served no intent. The stylesheet of `index.styl` was built, and downloaded, once for the callback page and once for the app the entry imports.
- Scope: `apps/intents/src/index.tsx`, `apps/intents/src/features/callbackLogin.ts`, `apps/intents/index.html`.

## 2026-12-23, [Tech] The logo of the callback page of the intents is an inline SVG

- Decision: replaces the data URI of the decision of 2026-12-23, “The callback page of the intents paints the logo before its scripts”: `callback.html` holds the logo as an inline `<svg>`.
- Asked by: twake-frontperf, the check of [#2331](https://github.com/linagora/twake-calendar-frontend/pull/2331#issuecomment-7983071297), 2026-12-23 (`dom_nodes_end`, `dom_nodes_growth`).
- Why: with an image, in an `<img>` or a CSS background, Chromium kept the callback document (23 nodes) in memory once the frame was closed; with an inline `<svg>` it keeps none, and the first paint is as early.
- Scope: `apps/intents/rsbuild.config.ts`, `apps/intents/index.html`.
