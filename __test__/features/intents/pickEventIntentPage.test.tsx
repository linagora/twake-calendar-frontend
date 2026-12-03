// First: the mocks of the harness must be in place when the app loads
import {
  CAL_ID,
  CHAT,
  USER_ID,
  answerHandshake,
  answers,
  fakeTodayBeforeTheMeetings,
  findMessage,
  foundAt,
  notFound,
  resetServers,
  sentOfType,
  settle,
  signedInStore,
  stackIntent,
  t,
  writes
} from './openEventIntentHarness'
import type { Mock } from 'vitest'
import { fetchEventByUid } from '@common/features/Calendars/CalendarDAO'
import type { VCalComponent } from '@common/features/Calendars/types/CalendarData'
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
// The calendar server (the network, mocked as the OPEN specs do):
//  - the REPORT of a calendar over a period gives the occurrences of a series
//    expanded, each with its RECURRENCE-ID, the times in UTC;
//  - the lookup of a UID gives the event as stored: a series as its master,
//    in the zone it was written in, with its overrides.

const PARIS = 'Europe/Paris'
const DAY = 24 * 3600 * 1000

type Prop = [string, Record<string, string>, string, unknown]
const props = (
  uid: string,
  title: string,
  extra: Prop[],
  { status }: { status?: string } = {}
): Prop[] => [
  ['uid', {}, 'text', uid],
  ['summary', {}, 'text', title],
  ...extra,
  ...(status ? ([['status', {}, 'text', status]] as Prop[]) : []),
  ['organizer', { cn: 'Bob' }, 'cal-address', 'mailto:bob@example.com'],
  [
    'attendee',
    { cn: 'Bob', partstat: 'ACCEPTED', role: 'CHAIR' },
    'cal-address',
    'mailto:bob@example.com'
  ],
  [
    'attendee',
    { cn: 'test', partstat: 'ACCEPTED', rsvp: 'TRUE' },
    'cal-address',
    'mailto:test@test.com'
  ],
  [
    'attendee',
    { cn: 'Carol', partstat: 'NEEDS-ACTION', rsvp: 'TRUE' },
    'cal-address',
    'mailto:carol@example.com'
  ]
]
const vevent = (p: Prop[]): unknown => ['vevent', p, []]
const vtimezone = (): unknown => [
  'vtimezone',
  [['tzid', {}, 'text', PARIS]],
  []
]
const dateTime = (name: string, value: string, tzid?: string): Prop => [
  name,
  tzid ? { tzid } : {},
  'date-time',
  value
]
const calendarObject = (...components: unknown[]): VCalComponent =>
  ['vcalendar', [], components] as unknown as VCalComponent

// ---- The events of the user -------------------------------------------

// A daily stand-up at 10:00 Paris (09:00Z), started on 16 November, so its
// master lies in the past. 25 November is left out (EXDATE), 22 November is
// moved to 14:00 Paris, 24 November is cancelled.
const STANDUP = 'standup-1'
type Occurrence = { start: number; end: number; vevent: unknown }
const standupExpanded = (): Occurrence[] => {
  const first = Date.UTC(2026, 10, 16, 9)
  const out: Occurrence[] = []
  for (let day = 0; day < 120; day += 1) {
    const at = first + day * DAY
    const iso = (ms: number): string =>
      new Date(ms).toISOString().replace('.000Z', 'Z')
    const id = iso(at)
    if (id.startsWith('2026-11-25')) continue
    const moved = id.startsWith('2026-11-22')
    const cancelled = id.startsWith('2026-11-24')
    const start = moved ? at + 4 * 3600 * 1000 : at
    out.push({
      start,
      end: start + 1800 * 1000,
      vevent: vevent(
        props(
          STANDUP,
          'Daily standup',
          [
            dateTime('recurrence-id', id),
            dateTime('dtstart', iso(start)),
            dateTime('dtend', iso(start + 1800 * 1000))
          ],
          { status: cancelled ? 'CANCELLED' : undefined }
        )
      )
    })
  }
  return out
}

const oneOff = (
  uid: string,
  title: string,
  startZ: string,
  endZ: string,
  status?: string
): Occurrence => ({
  start: Date.parse(startZ),
  end: Date.parse(endZ),
  vevent: vevent(
    props(uid, title, [dateTime('dtstart', startZ), dateTime('dtend', endZ)], {
      status
    })
  )
})

const DESIGN = 'design-1'
const objects = (): { uid: string; items: Occurrence[] }[] => [
  {
    uid: DESIGN,
    items: [
      oneOff(
        DESIGN,
        'Design review',
        '2026-11-23T15:00:00Z',
        '2026-11-23T16:00:00Z'
      )
    ]
  },
  { uid: STANDUP, items: standupExpanded() },
  {
    uid: 'retro-1',
    items: [
      oneOff('retro-1', 'Retro', '2026-11-22T16:00:00Z', '2026-11-22T17:00:00Z')
    ]
  },
  {
    uid: 'old-1',
    items: [
      oneOff(
        'old-1',
        'Old planning',
        '2026-11-18T09:00:00Z',
        '2026-11-18T10:00:00Z'
      )
    ]
  },
  {
    uid: 'lunch-1',
    items: [
      oneOff(
        'lunch-1',
        'Cancelled lunch',
        '2026-11-24T11:00:00Z',
        '2026-11-24T12:00:00Z',
        'CANCELLED'
      )
    ]
  }
]

// The stored events
const storedStandup = (): VCalComponent =>
  calendarObject(
    vevent(
      props(STANDUP, 'Daily standup', [
        dateTime('dtstart', '2026-11-16T10:00:00', PARIS),
        dateTime('dtend', '2026-11-16T10:30:00', PARIS),
        ['rrule', {}, 'recur', { freq: 'DAILY' }],
        dateTime('exdate', '2026-11-25T10:00:00', PARIS)
      ])
    ),
    vevent(
      props(STANDUP, 'Daily standup', [
        dateTime('recurrence-id', '2026-11-22T10:00:00', PARIS),
        dateTime('dtstart', '2026-11-22T14:00:00', PARIS),
        dateTime('dtend', '2026-11-22T14:30:00', PARIS)
      ])
    ),
    vevent(
      props(
        STANDUP,
        'Daily standup',
        [
          dateTime('recurrence-id', '2026-11-24T10:00:00', PARIS),
          dateTime('dtstart', '2026-11-24T10:00:00', PARIS),
          dateTime('dtend', '2026-11-24T10:30:00', PARIS)
        ],
        { status: 'CANCELLED' }
      )
    ),
    vtimezone()
  )
const storedDesign = (): VCalComponent =>
  calendarObject(
    vevent(
      props(DESIGN, 'Design review', [
        dateTime('dtstart', '2026-11-23T16:00:00', PARIS),
        dateTime('dtend', '2026-11-23T17:00:00', PARIS)
      ])
    ),
    vtimezone()
  )
const storedEvents = (): Record<string, () => VCalComponent> => ({
  [STANDUP]: storedStandup,
  [DESIGN]: storedDesign
})

// ---- The server --------------------------------------------------------

const server = {
  // The REPORT of a calendar: held until released, or failed
  hold: null as Promise<void> | null,
  failure: null as Error | null,
  events: objects,
  stored: storedEvents(),
  failLookup: new Set<string>()
}
const serverError = (): Error =>
  Object.assign(new Error('Server down'), { response: { status: 500 } })

const parseApiDate = (value: string): number => {
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/.exec(value)
  if (!m) return Date.parse(value)
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
}

const installServer = (): void => {
  server.hold = null
  server.failure = null
  server.events = objects
  server.stored = storedEvents()
  server.failLookup.clear()
  ;(api as unknown as Mock).mockImplementation(
    async (url: string, init?: { method?: string; body?: string }) => {
      if (init?.method === 'REPORT' && url === `dav/calendars/${CAL_ID}.json`) {
        await server.hold
        if (server.failure) throw server.failure
        const { match } = JSON.parse(init.body ?? '{}') as {
          match: { start: string; end: string }
        }
        const from = parseApiDate(match.start)
        const to = parseApiDate(match.end)
        const items = server.events().flatMap(({ uid, items: occurrences }) => {
          // A time-range returns what OVERLAPS the period, as CalDAV does
          const inside = occurrences.filter(
            ({ start, end }) => start < to && end > from
          )
          if (inside.length === 0) return []
          return [
            {
              _links: { self: { href: `/calendars/${CAL_ID}/${uid}.ics` } },
              etag: '"1"',
              status: 200,
              data: [
                'vcalendar',
                [],
                [...inside.map(({ vevent }) => vevent), vtimezone()]
              ]
            }
          ]
        })
        return {
          ok: true,
          json: async () => ({
            _embedded: { 'sync-token': '1', 'dav:item': items }
          })
        }
      }
      throw new Error(`Unexpected request ${init?.method ?? 'GET'} ${url}`)
    }
  )
  ;(fetchEventByUid as Mock).mockImplementation(
    async (home: string, uid: string) => {
      if (server.failLookup.has(uid)) throw serverError()
      const read = server.stored[uid]
      if (home !== USER_ID || !read) throw notFound()
      return foundAt(read(), `/calendars/${CAL_ID}/${uid}.ics`)
    }
  )
}

// ---- The page ----------------------------------------------------------

const openPick = async (
  action = 'PICK',
  store = signedInStore()
): Promise<void> => {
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
const instant = (value: unknown): number => Date.parse(String(value))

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
      await openPick('pick')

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
      const rowOf = (title: string): HTMLElement =>
        within(list).getByText(title).closest('li') as HTMLElement
      const name = t('eventPreview.recurrentEvent')
      expect(
        within(rowOf('Daily standup')).getByRole('img', { name })
      ).toBeInTheDocument()
      expect(
        within(rowOf('Design review')).queryByRole('img', { name })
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
      expect(instant(event.start)).toBe(Date.UTC(2026, 10, 23, 15))
      expect(instant(event.end)).toBe(Date.UTC(2026, 10, 23, 16))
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
      expect(instant(event.start)).toBe(Date.UTC(2026, 10, 16, 9))
      expect(instant(event.end)).toBe(Date.UTC(2026, 10, 16, 9, 30))
      const recurrence = event.recurrence as {
        rrule: string
        exdates: string[]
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
      server.stored[STANDUP] = () =>
        calendarObject(
          vevent(
            props(
              STANDUP,
              'Daily standup',
              [
                dateTime('dtstart', '2026-11-16T10:00:00', PARIS),
                dateTime('dtend', '2026-11-16T10:30:00', PARIS),
                ['rrule', {}, 'recur', { freq: 'DAILY' }]
              ],
              { status: 'CANCELLED' }
            )
          ),
          vtimezone()
        )
      await openPick()
      await findList()

      await userEvent.setup().click(screen.getByText('Daily standup'))

      const message = await screen.findByRole('alert', {}, { timeout: 10000 })
      expect(message).toHaveTextContent(/\S/)
      await settle()
      expect(answers()).toEqual([])
    })

    it('answers the exceptions and moved occurrences of an all-day series as dates', async () => {
      const ALL_DAY = 'offsite-1'
      const day = (name: string, value: string): Prop => [
        name,
        {},
        'date',
        value
      ]
      const offsite = (extra: Prop[]): unknown =>
        vevent(props(ALL_DAY, 'Weekly offsite', extra))
      server.events = () => [
        {
          uid: ALL_DAY,
          items: [
            {
              start: Date.UTC(2026, 10, 23),
              end: Date.UTC(2026, 10, 24),
              vevent: offsite([
                day('recurrence-id', '2026-11-23'),
                day('dtstart', '2026-11-23'),
                day('dtend', '2026-11-24')
              ])
            }
          ]
        }
      ]
      server.stored[ALL_DAY] = () =>
        calendarObject(
          offsite([
            day('dtstart', '2026-11-16'),
            day('dtend', '2026-11-17'),
            ['rrule', {}, 'recur', { freq: 'WEEKLY' }],
            day('exdate', '2026-11-30')
          ]),
          offsite([
            day('recurrence-id', '2026-12-07'),
            day('dtstart', '2026-12-08'),
            day('dtend', '2026-12-09')
          ]),
          offsite([
            day('recurrence-id', '2026-12-14'),
            day('dtstart', '2026-12-14'),
            day('dtend', '2026-12-15'),
            ['status', {}, 'text', 'CANCELLED']
          ])
        )
      await openPick()
      await screen.findByText('Weekly offsite', {}, { timeout: 10000 })

      await userEvent.setup().click(screen.getByText('Weekly offsite'))

      const event = await doneBy()
      expect(event).toMatchObject({ uid: ALL_DAY, allDay: true })
      const recurrence = event.recurrence as {
        rrule: string
        exdates: string[]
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

  // A series as the server expands it (one occurrence on 23 November) and as
  // it stores it (master of 16 November, 10:00 Paris, with `rule`)
  const serveSeries = (rule: Record<string, unknown>, extra: Prop[] = []) => {
    const id = 'series-1'
    server.events = () => [
      {
        uid: id,
        items: [
          {
            start: Date.UTC(2026, 10, 23, 9),
            end: Date.UTC(2026, 10, 23, 9, 30),
            vevent: vevent(
              props(id, 'Team series', [
                dateTime('recurrence-id', '2026-11-23T09:00:00Z'),
                dateTime('dtstart', '2026-11-23T09:00:00Z'),
                dateTime('dtend', '2026-11-23T09:30:00Z')
              ])
            )
          }
        ]
      }
    ]
    server.stored[id] = () =>
      calendarObject(
        vevent(
          props(id, 'Team series', [
            dateTime('dtstart', '2026-11-16T10:00:00', PARIS),
            dateTime('dtend', '2026-11-16T10:30:00', PARIS),
            ['rrule', {}, 'recur', rule],
            ...extra
          ])
        ),
        vtimezone()
      )
  }
  const pickSeries = async (): Promise<{
    rrule: string
    exdates: string[]
  }> => {
    await openPick()
    await screen.findByText('Team series', {}, { timeout: 10000 })
    await userEvent.setup().click(screen.getByText('Team series'))
    return ((await doneBy()).recurrence ?? {}) as {
      rrule: string
      exdates: string[]
    }
  }
  const parts = (rrule: string): string[] => rrule.split(';').sort()

  describe('the rule and the exceptions of a series', () => {
    it('keeps BYSETPOS of a monthly rule on the last working day', async () => {
      serveSeries({
        freq: 'MONTHLY',
        byday: ['MO', 'TU', 'WE', 'TH', 'FR'],
        bysetpos: -1
      })

      const { rrule } = await pickSeries()

      expect(parts(rrule)).toEqual(
        ['FREQ=MONTHLY', 'BYDAY=MO,TU,WE,TH,FR', 'BYSETPOS=-1'].sort()
      )
    })

    it('keeps BYMONTHDAY of a monthly rule', async () => {
      serveSeries({ freq: 'MONTHLY', bymonthday: 15 })

      const { rrule } = await pickSeries()

      expect(parts(rrule)).toEqual(['BYMONTHDAY=15', 'FREQ=MONTHLY'])
    })

    it('writes UNTIL as an RFC 5545 UTC date-time', async () => {
      serveSeries({ freq: 'DAILY', until: '2026-12-31T09:00:00Z' })

      const { rrule } = await pickSeries()

      expect(parts(rrule)).toEqual(['FREQ=DAILY', 'UNTIL=20261231T090000Z'])
    })

    it('gives an exception stored in another zone as local time of the series', async () => {
      // 04:00 in New York is 09:00Z, 10:00 in Paris
      serveSeries({ freq: 'DAILY' }, [
        dateTime('exdate', '2026-11-25T04:00:00', 'America/New_York')
      ])

      const { exdates } = await pickSeries()

      expect(exdates).toEqual(['2026-11-25T10:00:00'])
    })

    it('gives an exception stored in UTC as local time of the series', async () => {
      serveSeries({ freq: 'DAILY' }, [
        dateTime('exdate', '2026-11-26T09:00:00Z')
      ])

      const { exdates } = await pickSeries()

      expect(exdates).toEqual(['2026-11-26T10:00:00'])
    })
  })

  describe('an all-day event', () => {
    const OFFSITE = 'offsite-2'
    const serveAllDay = (first: string, endExclusive: string): void => {
      const day = (name: string, value: string): Prop => [
        name,
        {},
        'date',
        value
      ]
      const extra = [day('dtstart', first), day('dtend', endExclusive)]
      server.events = () => [
        {
          uid: OFFSITE,
          items: [
            {
              start: Date.parse(`${first}T00:00:00Z`),
              end: Date.parse(`${endExclusive}T00:00:00Z`),
              vevent: vevent(props(OFFSITE, 'Offsite', extra))
            }
          ]
        }
      ]
      server.stored[OFFSITE] = () =>
        calendarObject(vevent(props(OFFSITE, 'Offsite', extra)))
    }
    const pickOffsite = async (): Promise<Record<string, unknown>> => {
      await openPick()
      await screen.findByText('Offsite', {}, { timeout: 10000 })
      await userEvent.setup().click(screen.getByText('Offsite'))
      return doneBy()
    }
    const FULL_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/

    it('runs from midnight UTC of its day to midnight UTC of the next', async () => {
      serveAllDay('2026-11-26', '2026-11-27')

      const event = await pickOffsite()

      expect(event.allDay).toBe(true)
      expect(String(event.start)).toMatch(FULL_ISO)
      expect(String(event.end)).toMatch(FULL_ISO)
      expect(instant(event.start)).toBe(Date.UTC(2026, 10, 26))
      expect(instant(event.end)).toBe(Date.UTC(2026, 10, 27))
    })

    it('ends at midnight UTC of the day after its last day', async () => {
      serveAllDay('2026-11-26', '2026-11-28')

      const event = await pickOffsite()

      expect(String(event.end)).toMatch(FULL_ISO)
      expect(instant(event.start)).toBe(Date.UTC(2026, 10, 26))
      expect(instant(event.end)).toBe(Date.UTC(2026, 10, 28))
    })

    it('of today is still offered in the evening of a zone west of UTC', async () => {
      // 20:00 on 20 November in Los Angeles is 04:00Z on the 21st
      vi.setSystemTime(new Date('2026-11-21T04:00:00Z'))
      serveAllDay('2026-11-20', '2026-11-21')
      const base = signedInStore().getState()
      const store = setupStore({
        ...base,
        settings: { ...base.settings, timeZone: 'America/Los_Angeles' }
      })

      await openPick('PICK', store)

      await screen.findByText('Offsite', {}, { timeout: 10000 })
    })
  })

  describe('a choice being read', () => {
    it('is the only one answered when the user chooses another row meanwhile', async () => {
      const lookUp = (fetchEventByUid as Mock).getMockImplementation() as (
        ...args: unknown[]
      ) => Promise<unknown>
      let release: () => void = () => undefined
      const gate = new Promise<void>(resolve => {
        release = resolve
      })
      ;(fetchEventByUid as Mock).mockImplementation(
        async (home: string, uid: string) => {
          if (uid === DESIGN) await gate
          return lookUp(home, uid)
        }
      )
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
      await openPick('DELETE')

      await findMessage('unsupported')
    })
  })
})
