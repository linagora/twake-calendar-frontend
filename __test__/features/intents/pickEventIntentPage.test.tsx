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
  cancelStoredStandup,
  installServer,
  serveAllDay,
  serveSeries,
  serveWeeklyOffsite,
  server,
  serverError,
  stamps,
  timedWithoutEnd
} from './pickEventIntentServer'
import type { Lookup } from './pickEventIntentServer'
import type { Mock } from 'vitest'
import { fetchEventByUid } from '@common/features/Calendars/CalendarDAO'
import { setupStore } from '@common/app/store'
import { api } from '@common/utils/apiUtils'
import { IntentsApp } from '@private/IntentsApp'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'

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

const eventList = (): HTMLElement => {
  const lists = [
    ...screen.queryAllByRole('list'),
    ...screen.queryAllByRole('listbox'),
    ...screen.queryAllByRole('menu')
  ]
  if (lists.length === 0) throw new Error('No list of events on the page')
  return lists[0]
}

// The list of events, once the events are shown
const findList = async (): Promise<HTMLElement> => {
  await screen.findByText('Design review', {}, { timeout: 10000 })
  return eventList()
}

const titlesShown = (): string[] =>
  [
    'Daily standup',
    'Design review',
    'Retro',
    'Old planning',
    'Cancelled lunch'
  ].filter(title => screen.queryByText(title) !== null)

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

      await findList()
      expect(sentOfType('ready')).toHaveLength(1)
      expect(screen.getByText('Retro')).toBeInTheDocument()
      expect(screen.getByText('Daily standup')).toBeInTheDocument()
    })

    it('puts the soonest first', async () => {
      await openPick()

      const text = (await findList()).textContent ?? ''
      expect(text.indexOf('Daily standup')).toBeGreaterThanOrEqual(0)
      expect(text.indexOf('Daily standup')).toBeLessThan(text.indexOf('Retro'))
      expect(text.indexOf('Retro')).toBeLessThan(text.indexOf('Design review'))
    })

    // An event is offered until it ENDS. The row of the series: its day.
    const standupRow = async (): Promise<string | undefined> => {
      const list = await findList()
      expect(within(list).getAllByText('Daily standup')).toHaveLength(1)
      return within(list).getByText('Daily standup').closest('li, [role]')
        ?.textContent
    }

    it('marks the row of a series as recurrent, and not the row of a one-off event', async () => {
      await openPick()

      const list = await findList()
      const rowOf = (title: HTMLElement): HTMLElement =>
        title.closest('li') as HTMLElement
      const name = t('eventPreview.recurrentEvent')
      expect(
        within(rowOf(within(list).getByText('Daily standup'))).getByRole(
          'img',
          { name }
        )
      ).toBeInTheDocument()
      expect(
        within(rowOf(within(list).getByText('Design review'))).queryByRole(
          'img',
          { name }
        )
      ).toBeNull()
    })

    it('shows a daily series once, at its next occurrence', async () => {
      await openPick()

      // Today 09:00Z-09:30Z is not over: the 20th, not the 16th (where the
      // series began) nor the 21st
      const text = await standupRow()
      expect(text).toMatch(/\b20\b/)
      expect(text).not.toMatch(/\b21\b/)
    })

    it('still offers an occurrence that started and is not over', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:15:00Z'))
      await openPick()

      const text = await standupRow()
      expect(text).toMatch(/\b20\b/)
      expect(text).not.toMatch(/\b21\b/)
    })

    it('shows the next occurrence when today’s is over', async () => {
      vi.setSystemTime(new Date('2026-11-20T09:45:00Z'))
      await openPick()

      const text = await standupRow()
      expect(text).toMatch(/\b21\b/)
      expect(text).not.toMatch(/\b20\b/)
    })

    it('does not offer an event already over, nor a cancelled one', async () => {
      await openPick()

      await findList()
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

    it('has a name for the list and for the search', async () => {
      await openPick()

      expect(await findList()).toHaveAccessibleName()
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
      await findList()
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
      await findList()

      await userEvent.setup().type(await searchField(), 'DESIGN')

      await waitFor(() => expect(titlesShown()).toEqual(['Design review']))
    })

    it('says so when no event matches, and gives the list back when the search is cleared', async () => {
      const user = userEvent.setup()
      await openPick()
      await findList()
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
      await findList()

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
      await findList()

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
      await findList()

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
      const list = await findList()
      const row = within(list).getByText('Design review')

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
      await findList()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const message = await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      await settle()
      expect(answers()).toEqual([])
    })

    it('shows an error and does not answer when the stored series is cancelled', async () => {
      cancelStoredStandup()
      await openPick()
      await findList()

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
      const base = signedInStore().getState()
      const store = setupStore({
        ...base,
        settings: { ...base.settings, timeZone: 'America/Los_Angeles' }
      })

      await openPick({ store })

      await screen.findByText('Offsite', {}, { timeout: 10000 })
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
      await findList()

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
    it('holds list items only, each with its button', async () => {
      await openPick()
      const list = await findList()

      const items = within(list).getAllByRole('listitem')
      expect(items).toHaveLength(3)
      expect(items.every(item => item.parentElement === list)).toBe(true)
      expect(list.children).toHaveLength(items.length)
      items.forEach(item => {
        expect(within(item).getByRole('button')).toBeInTheDocument()
      })
    })
  })

  describe('the close', () => {
    it('cancels the intent: the client gets null, and nothing was written', async () => {
      await openPick()
      await findList()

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

  describe('the other intents', () => {
    it('still refuses what Calendar does not serve', async () => {
      await openPick({ action: 'DELETE' })

      await findMessage('unsupported')
    })
  })
})
