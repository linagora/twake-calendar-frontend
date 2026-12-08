// First: the mocks of the harness must be in place when the app loads
import {
  CHAT,
  answerHandshake,
  answers,
  fakeTodayBeforeTheMeetings,
  findMessage,
  resetServers,
  sentOfType,
  settle,
  signedInStore,
  stackIntent,
  t,
  writes
} from './openEventIntentHarness'
import {
  ALL_DAY,
  DESIGN,
  PARIS,
  STANDUP,
  UTC_SERIES,
  cancelStoredStandup,
  installServer,
  place,
  serveAllDay,
  serveEvents,
  serveSeries,
  serveUtcSeries,
  serveWeeklyOffsite,
  server,
  serverError,
  stamps,
  timedWithoutEnd,
  videoConference
} from './pickEventIntentServer'
import type { Lookup, OneOffDescription } from './pickEventIntentServer'
import type { Mock } from 'vitest'
import { fetchEventByUid } from '@common/features/Calendars/CalendarDAO'
import { setupStore } from '@common/app/store'
import fr from '@common/locales/fr.json'
import { api } from '@common/utils/apiUtils'
import { IntentsApp } from '@intents/IntentsApp'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'

// The zone of the browser, set by the case
const browser = vi.hoisted(() => ({ timeZone: 'UTC' }))
vi.mock('@common/utils/timezone', async () => ({
  ...(await vi.importActual('@common/utils/timezone')),
  get browserDefaultTimeZone() {
    return browser.timeZone
  }
}))

// Twake Chat lets a user pick an event of their calendar, to send it to a
// room or associate it with that room:
//   intents.create('PICK', 'io.cozy.calendar.events', {})
// The stack frames /intents?intent=<id> of Calendar in the dialog of Chat.
// The page lists the coming events of the user, soonest first, with a search;
// choosing one answers `done` with the result of CREATE plus `recurrence`
// (null for a one-off event); closing answers `cancel` (null).
// Today is 20 November 2026, 09:00 UTC (fakeTodayBeforeTheMeetings).
//
// The calendar server (the network, mocked as the OPEN specs do) and the
// events it serves are in ./pickEventIntentServer.

// ---- The page ----------------------------------------------------------

type OpenOptions = { action?: string; store?: ReturnType<typeof signedInStore> }
const openPick = async ({
  action = 'PICK',
  store = signedInStore()
}: OpenOptions = {}): Promise<void> => {
  stackIntent.action = action
  window.history.replaceState(null, '', '/intents?intent=intent-1')
  render(
    <Provider store={store}>
      <IntentsApp />
    </Provider>
  )
  await answerHandshake({})
}

const isLoading = (): boolean =>
  screen.queryByTestId('loading') !== null ||
  screen.queryByRole('progressbar') !== null

const searchField = async (): Promise<HTMLElement> => {
  await waitFor(() =>
    expect(
      screen.queryAllByRole('searchbox').length +
        screen.queryAllByRole('textbox').length
    ).toBeGreaterThan(0)
  )
  return (
    screen.queryAllByRole('searchbox')[0] ?? screen.getAllByRole('textbox')[0]
  )
}

// The events are shown once the first of them is
const findEvents = async (): Promise<void> => {
  await screen.findByText('Design review', {}, { timeout: 10000 })
}
const findTitle = async (title: string): Promise<HTMLElement> =>
  screen.findByText(title, {}, { timeout: 10000 })

// What the page says, day by day: the headers (the title of the page apart)
const dayHeaders = (): string[] =>
  screen
    .queryAllByRole('heading')
    .map(heading => heading.textContent ?? '')
    .filter(
      text => ![t('intents.pick.title'), fr.intents.pick.title].includes(text)
    )
// The list of a day, labelled by its header
const listOf = (day: string | RegExp): HTMLElement =>
  screen.getByRole('list', { name: day })
const rowOf = (title: string): HTMLElement =>
  screen.getByText(title).closest('li') as HTMLElement
const TODAY = t('menubar.today')
// The words of the design that en.json does not hold yet
const WORDS = {
  tomorrow: 'Tomorrow',
  now: 'Now',
  recurring: 'Recurring',
  videoConference: 'Video conference'
}
// "10:00 – 10:30": hours only, 24 h
const hours = (from: string, to: string): RegExp =>
  new RegExp(`${from}\\s*[–-]\\s*${to}`)

// The store of a user whose zone is `timeZone`
const storeIn = (timeZone: string): ReturnType<typeof signedInStore> => {
  const base = signedInStore().getState()
  return setupStore({
    ...base,
    settings: { ...base.settings, timeZone }
  })
}

const titlesShown = (): string[] =>
  [
    'Daily standup',
    'Design review',
    'Retro',
    'Old planning',
    'Cancelled lunch'
  ].filter(title => screen.queryByText(title) !== null)

// An event is offered until it ENDS. The day of the series: the list of
// its header holds it once
const standupIsUnder = async (day: string): Promise<void> => {
  await findEvents()
  expect(within(listOf(day)).getAllByText('Daily standup')).toHaveLength(1)
  expect(screen.getAllByText('Daily standup')).toHaveLength(1)
}

const doneBy = async (): Promise<Record<string, unknown>> => {
  await waitFor(() => expect(answers()).toHaveLength(1))
  const [[message, origin]] = answers()
  expect(message.type).toBe('intent-intent-1:done')
  expect(origin).toBe(CHAT)
  return message.document as Record<string, unknown>
}

const cancelled = [[{ type: 'intent-intent-1:cancel' }, CHAT]]
type Picked = Record<string, unknown>
const startOf = ({ start }: Picked): number => Date.parse(String(start))
const endOf = ({ end }: Picked): number => Date.parse(String(end))
const LOS_ANGELES = 'America/Los_Angeles'
type Series = { rrule: string; exdates: string[] }

describe('the event Twake Chat asks a user to pick with a cozy-stack intent', () => {
  fakeTodayBeforeTheMeetings()

  beforeEach(() => {
    resetServers()
    installServer()
  })
  afterEach(() => {
    stackIntent.action = 'OPEN'
  })

  describe('the list', () => {
    it('shows the coming events of the user, for PICK in any case', async () => {
      await openPick({ action: 'pick' })

      await findEvents()
      expect(sentOfType('ready')).toHaveLength(1)
      expect(screen.getByText('Retro')).toBeInTheDocument()
      expect(screen.getByText('Daily standup')).toBeInTheDocument()
    })

    it('puts the soonest first', async () => {
      await openPick()

      await findEvents()
      const text = screen
        .getAllByRole('list')
        .map(list => list.textContent)
        .join(' ')
      expect(text.indexOf('Daily standup')).toBeGreaterThanOrEqual(0)
      expect(text.indexOf('Daily standup')).toBeLessThan(text.indexOf('Retro'))
      expect(text.indexOf('Retro')).toBeLessThan(text.indexOf('Design review'))
    })

    it('says Recurring on the row of a series, and not on the row of a one-off event', async () => {
      await openPick()

      await findEvents()
      expect(
        within(rowOf('Daily standup')).getByText(WORDS.recurring)
      ).toBeInTheDocument()
      expect(
        within(rowOf('Design review')).queryByText(WORDS.recurring)
      ).toBeNull()
    })

    it('shows a daily series once, at its next occurrence', async () => {
      await openPick()

      // Today 09:00Z-09:30Z is not over: today, not the 16th (where the
      // series began) nor tomorrow
      await standupIsUnder(TODAY)
    })

    it('still offers an occurrence that started and is not over', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:15:00Z'))
      await openPick()

      await standupIsUnder(TODAY)
    })

    it('shows the next occurrence when today’s is over', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:45:00Z'))
      await openPick()

      await standupIsUnder(WORDS.tomorrow)
    })

    it('does not offer an event already over, nor a cancelled one', async () => {
      await openPick()

      await findEvents()
      expect(titlesShown()).toEqual(['Daily standup', 'Design review', 'Retro'])
    })

    // RFC 5545 §3.6.1: a timed event with neither DTEND nor DURATION ends at
    // its start. The parser gives it a display end 30 minutes later
    // (`implicitEnd`); that is for drawing it, not for what is "not over".
    it('does not offer a timed event with no end once it has started', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:15:00Z'))
      server.events = () => [
        timedWithoutEnd({
          uid: 'quick-1',
          title: 'Quick sync',
          startZ: '2026-11-20T09:00:00Z'
        }),
        timedWithoutEnd({
          uid: 'later-1',
          title: 'Later sync',
          startZ: '2026-11-20T11:00:00Z'
        })
      ]
      await openPick()

      await screen.findByText('Later sync', {}, { timeout: 10000 })
      expect(screen.queryByText('Quick sync')).toBeNull()
    })

    it('has a name for each list and for the search', async () => {
      await openPick()

      await findEvents()
      screen
        .getAllByRole('list')
        .forEach(list => expect(list).toHaveAccessibleName())
      expect(await searchField()).toHaveAccessibleName()
    })

    it('shows a loader while the events load', async () => {
      let release: () => void = () => undefined
      server.hold = new Promise(resolve => {
        release = resolve
      })
      await openPick()

      await waitFor(() => expect(isLoading()).toBe(true))
      expect(screen.queryByText('Design review')).toBeNull()
      release()
      await findEvents()
      expect(isLoading()).toBe(false)
    })

    it('says so when the user has no coming event', async () => {
      server.events = () => []
      await openPick()

      const message = await screen.findByRole('status', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      expect(titlesShown()).toEqual([])
      expect(isLoading()).toBe(false)
    })

    it('says so when the server fails, and lets the user close', async () => {
      server.failure = serverError()
      await openPick()

      const message = await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      expect(titlesShown()).toEqual([])
      // The client is not answered behind the user's back
      await settle()
      expect(answers()).toEqual([])
      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: t('actions.close') }))
      await waitFor(() => expect(answers()).toEqual(cancelled))
    })
  })

  describe('the search', () => {
    it('narrows the list to the events whose title matches, in any case', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().type(await searchField(), 'DESIGN')

      await waitFor(() => expect(titlesShown()).toEqual(['Design review']))
    })

    it('says so when no event matches, and gives the list back when the search is cleared', async () => {
      const user = userEvent.setup()
      await openPick()
      await findEvents()
      const field = await searchField()

      await user.type(field, 'zzzz')
      const message = await screen.findByRole('status')
      expect(message).toHaveTextContent(/\S/)
      expect(titlesShown()).toEqual([])

      await user.clear(field)
      await waitFor(() =>
        expect(titlesShown()).toEqual([
          'Daily standup',
          'Design review',
          'Retro'
        ])
      )
    })
  })

  describe('the choice', () => {
    it('answers a one-off event as CREATE does, with no recurrence', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Design review'))

      const event = await doneBy()
      expect(event).toMatchObject({
        uid: DESIGN,
        title: 'Design review',
        allDay: false,
        timeZone: PARIS,
        videoConferenceUrl: null,
        url: `${window.location.origin}/events/${DESIGN}`,
        recurrence: null
      })
      // 16:00 in Paris
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 23, 15))
      expect(endOf(event)).toBe(Date.UTC(2026, 10, 23, 16))
      expect(event.attendees).toEqual(
        expect.arrayContaining([
          { email: 'bob@example.com', name: 'Bob' },
          { email: 'test@test.com', name: 'test' },
          { email: 'carol@example.com', name: 'Carol' }
        ])
      )
    })

    it('answers a series with its stored master and its rule, its exceptions and its moved occurrences', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const event = await doneBy()
      // The series, never the occurrence the list showed
      expect(event).toMatchObject({
        uid: STANDUP,
        title: 'Daily standup',
        allDay: false,
        timeZone: PARIS,
        url: `${window.location.origin}/events/${STANDUP}`
      })
      // The master (16 November), not the occurrence the list showed
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 16, 9))
      expect(endOf(event)).toBe(Date.UTC(2026, 10, 16, 9, 30))
      const recurrence = event.recurrence as Series & {
        overrides: unknown[]
      }
      expect(recurrence.rrule).toBe('FREQ=DAILY')
      // Local times of the zone of the event
      expect(recurrence.exdates).toEqual(['2026-11-25T10:00:00'])
      expect(recurrence.overrides).toHaveLength(2)
      expect(recurrence.overrides).toEqual(
        expect.arrayContaining([
          {
            recurrenceId: '2026-11-22T10:00:00',
            start: '2026-11-22T14:00:00',
            end: '2026-11-22T14:30:00',
            cancelled: false
          },
          {
            recurrenceId: '2026-11-24T10:00:00',
            start: '2026-11-24T10:00:00',
            end: '2026-11-24T10:30:00',
            cancelled: true
          }
        ])
      )
    })

    it('answers once, and writes nothing to the server', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Design review'))
      await doneBy()
      await settle()

      expect(answers()).toHaveLength(1)
      expect(writes()).toEqual([])
      // Only reads: the REPORT of the calendar and the lookup of the event
      const methods = (api as unknown as Mock).mock.calls.map(
        ([, init]) => (init as { method?: string } | undefined)?.method ?? 'GET'
      )
      expect(
        methods.every(method => method === 'REPORT' || method === 'GET')
      ).toBe(true)
    })

    it('can be reached and chosen with the keyboard alone', async () => {
      const user = userEvent.setup()
      await openPick()
      await findEvents()
      const row = screen.getByText('Design review')

      for (
        let presses = 0;
        presses < 20 &&
        !row.closest('li, [role]')?.contains(document.activeElement);
        presses += 1
      ) {
        await user.tab()
      }
      expect(row.closest('li, [role]')).toContainElement(
        document.activeElement as HTMLElement
      )
      await user.keyboard('{Enter}')

      expect(await doneBy()).toMatchObject({ uid: DESIGN })
    })

    it('shows an error and does not answer when the chosen series cannot be read', async () => {
      server.failLookup.add(STANDUP)
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const message = await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      await settle()
      expect(answers()).toEqual([])
    })

    it('shows an error and does not answer when the stored series is cancelled', async () => {
      cancelStoredStandup()
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const message = await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      await settle()
      expect(answers()).toEqual([])
    })

    it('answers the exceptions and moved occurrences of an all-day series as dates', async () => {
      serveWeeklyOffsite()
      await openPick()
      await screen.findByText('Weekly offsite', {}, { timeout: 10000 })

      await userEvent.setup().click(screen.getByText('Weekly offsite'))

      const event = await doneBy()
      expect(event).toMatchObject({ uid: ALL_DAY, allDay: true })
      const recurrence = event.recurrence as Series & {
        overrides: unknown[]
      }
      expect(recurrence.rrule).toBe('FREQ=WEEKLY')
      expect(recurrence.exdates).toEqual(['2026-11-30'])
      expect(recurrence.overrides).toHaveLength(2)
      expect(recurrence.overrides).toEqual(
        expect.arrayContaining([
          {
            recurrenceId: '2026-12-07',
            start: '2026-12-08',
            end: '2026-12-09',
            cancelled: false
          },
          {
            recurrenceId: '2026-12-14',
            start: '2026-12-14',
            end: '2026-12-15',
            cancelled: true
          }
        ])
      )
    })
  })

  const pickSeries = async (): Promise<Series> => {
    await openPick()
    await screen.findByText('Team series', {}, { timeout: 10000 })
    await userEvent.setup().click(screen.getByText('Team series'))
    return ((await doneBy()).recurrence ?? {}) as Series
  }
  const parts = ({ rrule }: Series): string[] => rrule.split(';').sort()

  describe('the rule and the exceptions of a series', () => {
    it('keeps BYSETPOS of a monthly rule on the last working day', async () => {
      serveSeries({
        rule: {
          freq: 'MONTHLY',
          byday: ['MO', 'TU', 'WE', 'TH', 'FR'],
          bysetpos: -1
        }
      })

      const series = await pickSeries()

      expect(parts(series)).toEqual(
        ['FREQ=MONTHLY', 'BYDAY=MO,TU,WE,TH,FR', 'BYSETPOS=-1'].sort()
      )
    })

    it('keeps BYMONTHDAY of a monthly rule', async () => {
      serveSeries({ rule: { freq: 'MONTHLY', bymonthday: 15 } })

      const series = await pickSeries()

      expect(parts(series)).toEqual(['BYMONTHDAY=15', 'FREQ=MONTHLY'])
    })

    it('writes UNTIL as an RFC 5545 UTC date-time', async () => {
      serveSeries({ rule: { freq: 'DAILY', until: '2026-12-31T09:00:00Z' } })

      const series = await pickSeries()

      expect(parts(series)).toEqual(['FREQ=DAILY', 'UNTIL=20261231T090000Z'])
    })

    it('gives an exception stored in another zone as local time of the series', async () => {
      // 04:00 in New York is 09:00Z, 10:00 in Paris
      serveSeries({
        rule: { freq: 'DAILY' },
        extra: stamps({
          tzid: 'America/New_York',
          exdate: '2026-11-25T04:00:00'
        })
      })

      const { exdates } = await pickSeries()

      expect(exdates).toEqual(['2026-11-25T10:00:00'])
    })

    it('gives an exception stored in UTC as local time of the series', async () => {
      serveSeries({
        rule: { freq: 'DAILY' },
        extra: stamps({ exdate: '2026-11-26T09:00:00Z' })
      })

      const { exdates } = await pickSeries()

      expect(exdates).toEqual(['2026-11-26T10:00:00'])
    })
  })

  describe('a series stored in UTC', () => {
    afterEach(() => {
      browser.timeZone = 'UTC'
    })

    it('stays in UTC, whatever the zone of the browser', async () => {
      browser.timeZone = PARIS
      serveUtcSeries()
      await openPick()
      await screen.findByText('UTC series', {}, { timeout: 10000 })

      await userEvent.setup().click(screen.getByText('UTC series'))

      const event = await doneBy()
      expect(event).toMatchObject({ uid: UTC_SERIES, timeZone: 'UTC' })
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 16, 9))
      expect(event.recurrence).toEqual({
        rrule: 'FREQ=DAILY',
        exdates: ['2026-11-25T09:00:00'],
        overrides: [
          {
            recurrenceId: '2026-11-22T09:00:00',
            start: '2026-11-22T13:00:00',
            end: '2026-11-22T13:30:00',
            cancelled: false
          }
        ]
      })
    })

    it('leaves a series with a TZID in its zone, the browser being elsewhere', async () => {
      browser.timeZone = LOS_ANGELES
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const event = await doneBy()
      expect(event).toMatchObject({ uid: STANDUP, timeZone: PARIS })
      expect((event.recurrence as Series).exdates).toEqual([
        '2026-11-25T10:00:00'
      ])
    })
  })

  describe('an all-day event', () => {
    const pickOffsite = async (): Promise<Record<string, unknown>> => {
      await openPick()
      await screen.findByText('Offsite', {}, { timeout: 10000 })
      await userEvent.setup().click(screen.getByText('Offsite'))
      return doneBy()
    }
    const FULL_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/

    it('runs from midnight UTC of its day to midnight UTC of the next', async () => {
      serveAllDay({ first: '2026-11-26', endExclusive: '2026-11-27' })

      const event = await pickOffsite()

      expect(event.allDay).toBe(true)
      expect(String(event.start)).toMatch(FULL_ISO)
      expect(String(event.end)).toMatch(FULL_ISO)
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 26))
      expect(endOf(event)).toBe(Date.UTC(2026, 10, 27))
    })

    it('ends at midnight UTC of the day after its last day', async () => {
      serveAllDay({ first: '2026-11-26', endExclusive: '2026-11-28' })

      const event = await pickOffsite()

      expect(String(event.end)).toMatch(FULL_ISO)
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 26))
      expect(endOf(event)).toBe(Date.UTC(2026, 10, 28))
    })

    it('of today is still offered in the evening of a zone west of UTC', async () => {
      // 20:00 on 20 November in Los Angeles is 04:00Z on the 21st
      vi.setSystemTime(new Date('2026-11-21T04:00:00Z'))
      serveAllDay({ first: '2026-11-20', endExclusive: '2026-11-21' })

      await openPick({ store: storeIn(LOS_ANGELES) })

      await screen.findByText('Offsite', {}, { timeout: 10000 })
    })

    it('of today is under Today, in the evening of a zone west of UTC', async () => {
      vi.setSystemTime(new Date('2026-11-21T04:00:00Z'))
      serveAllDay({ first: '2026-11-20', endExclusive: '2026-11-21' })

      await openPick({ store: storeIn(LOS_ANGELES) })

      await findTitle('Offsite')
      expect(within(listOf(TODAY)).getByText('Offsite')).toBeInTheDocument()
    })
  })

  // The list is filtered again with the clock of the click: what ended while
  // the page was open is no longer offered.
  describe('an event that ended while the list was open', () => {
    it('answers nothing for a one-off event over at the click, and drops its row', async () => {
      vi.setSystemTime(new Date('2026-11-22T15:00:00Z'))
      await openPick()
      await findEvents()
      expect(screen.getByText('Retro')).toBeInTheDocument()

      // Retro ran from 16:00 to 17:00
      vi.setSystemTime(new Date('2026-11-22T17:30:00Z'))
      await userEvent.setup().click(screen.getByText('Retro'))
      await settle()

      expect(fetchEventByUid).not.toHaveBeenCalled()
      expect(answers()).toHaveLength(0)
      await waitFor(() => expect(screen.queryByText('Retro')).toBeNull())
      expect(screen.getByText('Design review')).toBeInTheDocument()
    })

    it('still answers a series whose shown occurrence is over, and shows the next one', async () => {
      await openPick()
      await standupIsUnder(TODAY)

      // Today 09:00Z-09:30Z is over
      vi.setSystemTime(new Date('2026-11-20T09:45:00Z'))
      await userEvent.setup().click(screen.getByText('Daily standup'))

      const event = await doneBy()
      expect(event).toMatchObject({ uid: STANDUP, title: 'Daily standup' })
      expect(startOf(event)).toBe(Date.UTC(2026, 10, 16, 9))
      await standupIsUnder(WORDS.tomorrow)
    })

    it('answers an event still running at the click', async () => {
      vi.setSystemTime(new Date('2026-11-23T14:30:00Z'))
      await openPick()
      await findEvents()

      // Design review runs from 15:00 to 16:00
      vi.setSystemTime(new Date('2026-11-23T15:30:00Z'))
      await userEvent.setup().click(screen.getByText('Design review'))

      expect(await doneBy()).toMatchObject({ uid: DESIGN })
    })
  })

  describe('a choice being read', () => {
    it('is the only one answered when the user chooses another row meanwhile', async () => {
      const lookUp = (fetchEventByUid as Mock).getMockImplementation() as (
        ...call: Lookup
      ) => Promise<unknown>
      let release: () => void = () => undefined
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      ;(fetchEventByUid as Mock).mockImplementation(async (...call: Lookup) => {
        if (call[1] === DESIGN) await gate
        return lookUp(...call)
      })
      const user = userEvent.setup()
      await openPick()
      await findEvents()

      await user.click(screen.getByText('Design review'))
      await user.click(screen.getByText('Daily standup'))
      await settle()
      release()
      await waitFor(() => expect(answers().length).toBeGreaterThan(0))
      await settle()

      expect(answers()).toHaveLength(1)
      expect((answers()[0][0].document as { uid: string }).uid).toBe(DESIGN)
    })
  })

  describe('the structure of the list', () => {
    it('holds list items only, each with its button, one list per day', async () => {
      await openPick()
      await findEvents()

      const lists = screen.getAllByRole('list')
      expect(lists).toHaveLength(3)
      const items = lists.flatMap(list => [
        ...within(list).getAllByRole('listitem')
      ])
      expect(items).toHaveLength(3)
      lists.forEach(list => {
        expect(list.children).toHaveLength(1)
        expect(items.some(item => item.parentElement === list)).toBe(true)
      })
      items.forEach(item => {
        expect(within(item).getByRole('button')).toBeInTheDocument()
      })
    })
  })

  describe('the close', () => {
    it('cancels the intent: the client gets null, and nothing was written', async () => {
      await openPick()
      await findEvents()

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: t('actions.close') }))

      await waitFor(() => expect(answers()).toEqual(cancelled))
      await settle()
      expect(answers()).toEqual(cancelled)
      expect(writes()).toEqual([])
    })

    it('cancels from the empty list too', async () => {
      server.events = () => []
      await openPick()
      await screen.findByRole('status', {}, { timeout: 10000 })

      await userEvent
        .setup()
        .click(screen.getByRole('button', { name: t('actions.close') }))

      await waitFor(() => expect(answers()).toEqual(cancelled))
    })
  })

  // ---- The design of the list (day headers, rows) -----------------------

  // An event of the one-off kind, written as the specs below read it
  type Meeting = {
    title: string
    from: string
    to: string
    extra?: OneOffDescription['extra']
  }
  const serveMeetings = (meetings: Meeting[]): void =>
    serveEvents(
      meetings.map(({ title, from, to, extra }) => ({
        uid: title,
        title,
        startZ: from,
        endZ: to,
        extra
      }))
    )

  describe('the days', () => {
    it('puts each event under the header of its day, the soonest day first', async () => {
      await openPick()

      await findEvents()
      const [today, sunday, monday] = dayHeaders()
      expect(today).toBe(TODAY)
      expect(sunday).toMatch(/Sunday.*22.*November/)
      expect(monday).toMatch(/Monday.*23.*November/)
      expect(within(listOf(today)).getByText('Daily standup')).toBeVisible()
      expect(within(listOf(sunday)).getByText('Retro')).toBeVisible()
      expect(within(listOf(monday)).getByText('Design review')).toBeVisible()
      expect(within(listOf(today)).queryByText('Retro')).toBeNull()
    })

    it('puts the events of one day under one header, in one list', async () => {
      serveMeetings([
        {
          title: 'Late',
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-23T16:00:00Z'
        },
        {
          title: 'Early',
          from: '2026-11-23T08:00:00Z',
          to: '2026-11-23T09:00:00Z'
        }
      ])
      await openPick()

      await findTitle('Early')
      expect(dayHeaders()).toHaveLength(1)
      const rows = within(listOf(dayHeaders()[0])).getAllByRole('listitem')
      expect(rows).toHaveLength(2)
      expect(rows[0]).toHaveTextContent('Early')
      expect(rows[1]).toHaveTextContent('Late')
    })

    it('draws the header as a heading, not as an item of a list', async () => {
      await openPick()

      await findEvents()
      const header = screen.getByRole('heading', { name: TODAY })
      expect(header.closest('li')).toBeNull()
      expect(screen.queryAllByRole('listitem')).toHaveLength(3)
      expect(listOf(TODAY)).toHaveAccessibleName(TODAY)
    })

    it('calls the day after Tomorrow, and does not name today then', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:45:00Z'))
      await openPick()

      await findEvents()
      expect(dayHeaders()[0]).toBe(WORDS.tomorrow)
      expect(dayHeaders()).not.toContain(TODAY)
    })

    it('names another day of the year by its weekday and its date, without the year', async () => {
      await openPick()

      await findEvents()
      dayHeaders()
        .slice(1)
        .forEach(header => expect(header).not.toMatch(/2026/))
    })

    it('adds the year to a day of another year', async () => {
      serveMeetings([
        {
          title: 'New year',
          from: '2027-01-15T09:00:00Z',
          to: '2027-01-15T10:00:00Z'
        }
      ])
      await openPick()

      await findTitle('New year')
      expect(dayHeaders()).toEqual([
        expect.stringMatching(/Friday.*15.*January.*2027/)
      ])
    })

    it('speaks the language of the user', async () => {
      const base = signedInStore().getState()
      const store = setupStore({
        ...base,
        user: {
          ...base.user,
          coreConfig: { ...base.user.coreConfig, language: 'fr' }
        }
      })

      await openPick({ store })

      await findTitle('Retro')
      expect(dayHeaders()[0]).toBe(fr.menubar.today)
      expect(dayHeaders()[1]).toMatch(/dimanche.*22.*novembre/i)
    })

    // 23:30 and 00:30 of Paris are 22:30Z and 23:30Z: UTC puts both on the 20th
    it('cuts the days at midnight in the zone of the user', async () => {
      serveMeetings([
        {
          title: 'Before midnight',
          from: '2026-11-20T22:30:00Z',
          to: '2026-11-20T22:45:00Z'
        },
        {
          title: 'After midnight',
          from: '2026-11-20T23:30:00Z',
          to: '2026-11-20T23:45:00Z'
        }
      ])

      await openPick({ store: storeIn(PARIS) })

      await findTitle('After midnight')
      expect(within(listOf(TODAY)).getByText('Before midnight')).toBeVisible()
      expect(
        within(listOf(WORDS.tomorrow)).getByText('After midnight')
      ).toBeVisible()
    })

    // 20:00 on the 20th in Los Angeles is 04:00Z on the 21st
    it('calls Today the day of the user, when UTC is already the next', async () => {
      vi.setSystemTime(new Date('2026-11-21T04:00:00Z'))
      serveMeetings([
        {
          title: 'This evening',
          from: '2026-11-21T06:00:00Z',
          to: '2026-11-21T07:00:00Z'
        },
        {
          title: 'Tomorrow morning',
          from: '2026-11-21T17:00:00Z',
          to: '2026-11-21T18:00:00Z'
        }
      ])

      await openPick({ store: storeIn(LOS_ANGELES) })

      await findTitle('This evening')
      expect(within(listOf(TODAY)).getByText('This evening')).toBeVisible()
      expect(
        within(listOf(WORDS.tomorrow)).getByText('Tomorrow morning')
      ).toBeVisible()
    })
  })

  describe('a row', () => {
    it('shows the hours of the event in the zone of the user, without the date', async () => {
      await openPick({ store: storeIn(PARIS) })

      await findEvents()
      // 15:00Z-16:00Z and 16:00Z-17:00Z
      expect(rowOf('Design review')).toHaveTextContent(hours('16:00', '17:00'))
      expect(rowOf('Retro')).toHaveTextContent(hours('17:00', '18:00'))
      expect(rowOf('Daily standup')).toHaveTextContent(hours('10:00', '10:30'))
      ;['Design review', 'Retro', 'Daily standup'].forEach(title => {
        expect(rowOf(title)).not.toHaveTextContent(/November|\b2026\b/)
      })
    })

    it('shows the hours on 24 hours', async () => {
      await openPick({ store: storeIn(PARIS) })

      await findEvents()
      expect(rowOf('Retro')).not.toHaveTextContent(/\b[AP]M\b/i)
    })

    it('says All day for an all-day event, with no hour', async () => {
      serveAllDay({ first: '2026-11-26', endExclusive: '2026-11-27' })

      await openPick()

      await findTitle('Offsite')
      expect(
        within(listOf(/Thursday.*26.*November/)).getByText('Offsite')
      ).toBeVisible()
      expect(rowOf('Offsite')).toHaveTextContent(t('event.form.allDay'))
      expect(rowOf('Offsite')).not.toHaveTextContent(/\d{2}:\d{2}|November/)
    })

    it('says the last day of an all-day event over several days', async () => {
      serveAllDay({ first: '2026-11-26', endExclusive: '2026-11-28' })

      await openPick()

      await findTitle('Offsite')
      expect(rowOf('Offsite')).toHaveTextContent(t('event.form.allDay'))
      expect(rowOf('Offsite')).toHaveTextContent(/\b27\b/)
    })

    it('says the end date of a timed event over several days', async () => {
      serveMeetings([
        {
          title: 'Conference',
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-25T10:00:00Z'
        }
      ])

      await openPick({ store: storeIn(PARIS) })

      await findTitle('Conference')
      expect(rowOf('Conference')).toHaveTextContent(/16:00/)
      expect(rowOf('Conference')).toHaveTextContent(/\b25\b/)
      expect(rowOf('Conference')).toHaveTextContent(/11:00/)
    })

    it('shows the place of an event under its hours', async () => {
      serveMeetings([
        {
          title: 'Workshop',
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-23T16:00:00Z',
          extra: [place('Room 4, second floor')]
        }
      ])

      await openPick()

      await findTitle('Workshop')
      expect(rowOf('Workshop')).toHaveTextContent('Room 4, second floor')
    })

    it('says Video conference for an event that has one, not its address', async () => {
      serveMeetings([
        {
          title: 'Call',
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-23T16:00:00Z',
          extra: [videoConference('https://visio.example.com/abc')]
        }
      ])

      await openPick()

      await findTitle('Call')
      expect(rowOf('Call')).toHaveTextContent(WORDS.videoConference)
      expect(rowOf('Call')).not.toHaveTextContent('visio.example.com')
    })

    it('shows the place then Video conference for an event with both, never the address', async () => {
      serveMeetings([
        {
          title: 'Hybrid',
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-23T16:00:00Z',
          extra: [
            place('Room 4, second floor'),
            videoConference('https://visio.example.com/abc')
          ]
        }
      ])

      await openPick()

      await findTitle('Hybrid')
      expect(rowOf('Hybrid')).toHaveTextContent(
        `Room 4, second floor · ${WORDS.videoConference}`
      )
      expect(rowOf('Hybrid')).not.toHaveTextContent('visio.example.com')
    })

    it('shows neither a place nor Video conference for an event with none', async () => {
      await openPick()

      await findEvents()
      expect(rowOf('Design review')).not.toHaveTextContent(
        WORDS.videoConference
      )
    })

    it('says Now on an event running now, and on no other', async () => {
      serveMeetings([
        {
          title: 'Running',
          from: '2026-11-20T08:30:00Z',
          to: '2026-11-20T09:30:00Z'
        },
        {
          title: 'Later',
          from: '2026-11-20T11:00:00Z',
          to: '2026-11-20T12:00:00Z'
        }
      ])

      await openPick()

      await findTitle('Later')
      expect(within(rowOf('Running')).getByText(WORDS.now)).toBeInTheDocument()
      expect(within(rowOf('Later')).queryByText(WORDS.now)).toBeNull()
    })

    it('keeps the whole title of a long one in its accessible name', async () => {
      const long =
        `Review of the plan for the move of the whole team ${'and its guests '.repeat(8)}`.trim()
      serveMeetings([
        {
          title: long,
          from: '2026-11-23T15:00:00Z',
          to: '2026-11-23T16:00:00Z'
        }
      ])

      await openPick()

      await findTitle(long)
      expect(
        screen.getByRole('button', {
          name: (name: string) => name.includes(long)
        })
      ).toBeInTheDocument()
    })

    it('shows a progress on the row being read, and on it alone', async () => {
      const lookUp = (fetchEventByUid as Mock).getMockImplementation() as (
        ...call: Lookup
      ) => Promise<unknown>
      let release: () => void = () => undefined
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      ;(fetchEventByUid as Mock).mockImplementation(async (...call: Lookup) => {
        await gate
        return lookUp(...call)
      })
      await openPick()
      await findEvents()

      await userEvent.setup().click(screen.getByText('Design review'))

      await waitFor(() =>
        expect(
          within(rowOf('Design review')).getByRole('progressbar')
        ).toBeInTheDocument()
      )
      expect(within(rowOf('Retro')).queryByRole('progressbar')).toBeNull()
      expect(
        within(rowOf('Daily standup')).queryByRole('progressbar')
      ).toBeNull()
      release()
      await doneBy()
    })

    it('does nothing when another row is chosen by the keyboard while one is read', async () => {
      const lookUp = (fetchEventByUid as Mock).getMockImplementation() as (
        ...call: Lookup
      ) => Promise<unknown>
      let release: () => void = () => undefined
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      ;(fetchEventByUid as Mock).mockImplementation(async (...call: Lookup) => {
        await gate
        return lookUp(...call)
      })
      const user = userEvent.setup()
      await openPick()
      await findEvents()
      await user.click(screen.getByText('Design review'))

      within(rowOf('Retro')).getByRole('button').focus()
      await user.keyboard('{Enter}')
      release()

      expect(await doneBy()).toMatchObject({ uid: DESIGN })
      await settle()
      expect(answers()).toHaveLength(1)
    })
  })

  describe('the search field', () => {
    it('has the focus when the page opens', async () => {
      await openPick()

      await findEvents()
      expect(await searchField()).toHaveFocus()
    })

    it('has no clear button while empty, and one once filled that empties it', async () => {
      const user = userEvent.setup()
      await openPick()
      await findEvents()
      const field = await searchField()
      const clear = (): HTMLElement | null =>
        screen.queryByRole('button', { name: t('common.clear') })
      expect(clear()).toBeNull()

      await user.type(field, 'design')
      await user.click(clear() as HTMLElement)

      expect(field).toHaveValue('')
      expect(clear()).toBeNull()
      expect(titlesShown()).toEqual(['Daily standup', 'Design review', 'Retro'])
    })

    it('takes away the header of a day with nothing left under it', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().type(await searchField(), 'design')

      await waitFor(() => expect(dayHeaders()).toHaveLength(1))
      expect(dayHeaders()[0]).toMatch(/Monday.*23.*November/)
    })

    it('shows no header when no event matches', async () => {
      await openPick()
      await findEvents()

      await userEvent.setup().type(await searchField(), 'zzzz')

      await screen.findByRole('status')
      expect(dayHeaders()).toEqual([])
    })
  })

  describe('with nothing to show', () => {
    it('has no header when the user has no coming event', async () => {
      serveEvents([])
      await openPick()

      await screen.findByRole('status', {}, { timeout: 10000 })
      expect(dayHeaders()).toEqual([])
    })

    it('has no header when the server fails', async () => {
      server.failure = serverError()
      await openPick()

      await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(dayHeaders()).toEqual([])
    })
  })

  describe('the other intents', () => {
    it('still refuses what Calendar does not serve', async () => {
      await openPick({ action: 'DELETE' })

      await findMessage('unsupported')
    })
  })
})
