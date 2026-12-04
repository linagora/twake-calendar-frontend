// The calendar server of the PICK specs (the network, mocked as the OPEN specs
// do), and the events of the user it serves:
//  - the REPORT of a calendar over a period gives the occurrences of a series
//    expanded, each with its RECURRENCE-ID, the times in UTC;
//  - the lookup of a UID gives the event as stored: a series as its master,
//    in the zone it was written in, with its overrides.
// The harness comes first: its mocks must be in place when the app loads.
import { CAL_ID, USER_ID, foundAt, notFound } from './openEventIntentHarness'
import type { Mock } from 'vitest'
import { fetchEventByUid } from '@common/features/Calendars/CalendarDAO'
import type { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { api } from '@common/utils/apiUtils'

export const PARIS = 'Europe/Paris'
const HOUR = 3600 * 1000
const DAY = 24 * HOUR
const HALF_HOUR = HOUR / 2

// ---- Describing an event ----------------------------------------------

export type Prop = [string, Record<string, string>, string, unknown]
export type Occurrence = { start: number; end: number; vevent: unknown }
export type ServedEvent = { uid: string; items: Occurrence[] }

// What an event is: its UID, its title and the properties set apart
type EventDescription = {
  uid: string
  title: string
  extra: Prop[]
  status?: string
}
// A one-off event as the server expands it, its times in UTC
export type OneOffDescription = {
  uid: string
  title: string
  startZ: string
  endZ: string
  status?: string
  extra?: Prop[]
}
// Times by name; `tzid` says the zone they were written in, if any
type Times = Record<string, string>

const props = ({ uid, title, extra, status }: EventDescription): Prop[] => [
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
export const vevent = (description: EventDescription): unknown => [
  'vevent',
  props(description),
  []
]
const vtimezone = (): unknown => [
  'vtimezone',
  [['tzid', {}, 'text', PARIS]],
  []
]
export const calendarObject = (...components: unknown[]): VCalComponent =>
  ['vcalendar', [], components] as unknown as VCalComponent

// date-time properties: { dtstart: '2026-11-16T10:00:00', tzid: PARIS }
export const stamps = ({ tzid, ...times }: Times): Prop[] => {
  const params: Record<string, string> = tzid ? { tzid } : {}
  return Object.entries(times).map(([name, value]) => [
    name,
    params,
    'date-time',
    value
  ])
}
// date properties, for an all-day event
export const dates = (times: Times): Prop[] =>
  Object.entries(times).map(([name, value]) => [name, {}, 'date', value])

const iso = (at: Date): string => at.toISOString().replace('.000Z', 'Z')
const oneOff = ({
  uid,
  title,
  startZ,
  endZ,
  status,
  extra = []
}: OneOffDescription): Occurrence => ({
  start: Date.parse(startZ),
  end: Date.parse(endZ),
  vevent: vevent({
    uid,
    title,
    extra: [...stamps({ dtstart: startZ, dtend: endZ }), ...extra],
    status
  })
})

// The place of an event, and its video conference (the properties of the
// calendar server for them)
export const place = (value: string): Prop => ['location', {}, 'text', value]
export const videoConference = (url: string): Prop => [
  'x-openpaas-videoconference',
  {},
  'text',
  url
]

// ---- The events of the user -------------------------------------------

// A daily stand-up at 10:00 Paris (09:00Z), started on 16 November, so its
// master lies in the past. 25 November is left out (EXDATE), 22 November is
// moved to 14:00 Paris, 24 November is cancelled.
export const STANDUP = 'standup-1'
const standupOccurrence = (at: Date): Occurrence | null => {
  const id = iso(at)
  if (id.startsWith('2026-11-25')) return null
  const moved = id.startsWith('2026-11-22')
  const start = new Date(at.getTime() + (moved ? 4 * HOUR : 0))
  const end = new Date(start.getTime() + HALF_HOUR)
  return {
    start: start.getTime(),
    end: end.getTime(),
    vevent: vevent({
      uid: STANDUP,
      title: 'Daily standup',
      extra: stamps({
        'recurrence-id': id,
        dtstart: iso(start),
        dtend: iso(end)
      }),
      status: id.startsWith('2026-11-24') ? 'CANCELLED' : undefined
    })
  }
}
const standupExpanded = (): Occurrence[] => {
  const first = Date.UTC(2026, 10, 16, 9)
  const out: Occurrence[] = []
  for (let day = 0; day < 120; day += 1) {
    const occurrence = standupOccurrence(new Date(first + day * DAY))
    if (occurrence) out.push(occurrence)
  }
  return out
}

export const DESIGN = 'design-1'
const objects = (): ServedEvent[] => [
  {
    uid: DESIGN,
    items: [
      oneOff({
        uid: DESIGN,
        title: 'Design review',
        startZ: '2026-11-23T15:00:00Z',
        endZ: '2026-11-23T16:00:00Z'
      })
    ]
  },
  { uid: STANDUP, items: standupExpanded() },
  {
    uid: 'retro-1',
    items: [
      oneOff({
        uid: 'retro-1',
        title: 'Retro',
        startZ: '2026-11-22T16:00:00Z',
        endZ: '2026-11-22T17:00:00Z'
      })
    ]
  },
  {
    uid: 'old-1',
    items: [
      oneOff({
        uid: 'old-1',
        title: 'Old planning',
        startZ: '2026-11-18T09:00:00Z',
        endZ: '2026-11-18T10:00:00Z'
      })
    ]
  },
  {
    uid: 'lunch-1',
    items: [
      oneOff({
        uid: 'lunch-1',
        title: 'Cancelled lunch',
        startZ: '2026-11-24T11:00:00Z',
        endZ: '2026-11-24T12:00:00Z',
        status: 'CANCELLED'
      })
    ]
  }
]

// A timed event with neither DTEND nor DURATION. The server still returns it
// while its display end (30 minutes after the start) lies ahead.
// These one-off events, and no other
export const serveEvents = (descriptions: OneOffDescription[]): void => {
  server.events = () =>
    descriptions.map(description => ({
      uid: description.uid,
      items: [oneOff(description)]
    }))
}

export const timedWithoutEnd = ({
  uid,
  title,
  startZ
}: Omit<OneOffDescription, 'endZ'>): ServedEvent => {
  const start = Date.parse(startZ)
  return {
    uid,
    items: [
      {
        start,
        end: start + HALF_HOUR,
        vevent: vevent({ uid, title, extra: stamps({ dtstart: startZ }) })
      }
    ]
  }
}

// The stored events
const storedStandup = (): VCalComponent =>
  calendarObject(
    vevent({
      uid: STANDUP,
      title: 'Daily standup',
      extra: [
        ...stamps({
          tzid: PARIS,
          dtstart: '2026-11-16T10:00:00',
          dtend: '2026-11-16T10:30:00'
        }),
        ['rrule', {}, 'recur', { freq: 'DAILY' }],
        ...stamps({ tzid: PARIS, exdate: '2026-11-25T10:00:00' })
      ]
    }),
    vevent({
      uid: STANDUP,
      title: 'Daily standup',
      extra: stamps({
        tzid: PARIS,
        'recurrence-id': '2026-11-22T10:00:00',
        dtstart: '2026-11-22T14:00:00',
        dtend: '2026-11-22T14:30:00'
      })
    }),
    vevent({
      uid: STANDUP,
      title: 'Daily standup',
      extra: stamps({
        tzid: PARIS,
        'recurrence-id': '2026-11-24T10:00:00',
        dtstart: '2026-11-24T10:00:00',
        dtend: '2026-11-24T10:30:00'
      }),
      status: 'CANCELLED'
    }),
    vtimezone()
  )
const storedDesign = (): VCalComponent =>
  calendarObject(
    vevent({
      uid: DESIGN,
      title: 'Design review',
      extra: stamps({
        tzid: PARIS,
        dtstart: '2026-11-23T16:00:00',
        dtend: '2026-11-23T17:00:00'
      })
    }),
    vtimezone()
  )
const storedEvents = (): Record<string, () => VCalComponent> => ({
  [STANDUP]: storedStandup,
  [DESIGN]: storedDesign
})

// ---- The server --------------------------------------------------------

export const server = {
  // The REPORT of a calendar: held until released, or failed
  hold: null as Promise<void> | null,
  failure: null as Error | null,
  events: objects,
  stored: storedEvents(),
  failLookup: new Set<string>()
}
export const serverError = (): Error =>
  Object.assign(new Error('Server down'), { response: { status: 500 } })

type ApiInit = { method?: string; body?: string }
type ApiCall = [url: string, init?: ApiInit]
export type Lookup = [home: string, uid: string]
type Period = { from: number; to: number }

const MOMENT = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/
const apiMs = ({ value }: { value: string }): number => {
  const m = MOMENT.exec(value)
  if (!m) return Date.parse(value)
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])
}
const periodOf = ({ body }: ApiInit): Period => {
  const { match } = JSON.parse(body ?? '{}') as {
    match: { start: string; end: string }
  }
  return {
    from: apiMs({ value: match.start }),
    to: apiMs({ value: match.end })
  }
}

// A time-range returns what OVERLAPS the period, as CalDAV does
const reportItemsOf = ({
  served,
  period
}: {
  served: ServedEvent
  period: Period
}): unknown[] => {
  const inside = served.items.filter(
    ({ start, end }) => start < period.to && end > period.from
  )
  if (inside.length === 0) return []
  return [
    {
      _links: { self: { href: `/calendars/${CAL_ID}/${served.uid}.ics` } },
      etag: '"1"',
      status: 200,
      data: [
        'vcalendar',
        [],
        [...inside.map(({ vevent }) => vevent), vtimezone()]
      ]
    }
  ]
}

const answerReport = async (init: ApiInit): Promise<unknown> => {
  await server.hold
  if (server.failure) throw server.failure
  const period = periodOf(init)
  const items = server
    .events()
    .flatMap(served => reportItemsOf({ served, period }))
  return {
    ok: true,
    json: async () => ({ _embedded: { 'sync-token': '1', 'dav:item': items } })
  }
}

const isReport = ([url, init]: ApiCall): boolean =>
  init?.method === 'REPORT' && url === `dav/calendars/${CAL_ID}.json`

const answerApi = async (...call: ApiCall): Promise<unknown> => {
  if (isReport(call)) return answerReport(call[1] ?? {})
  throw new Error(`Unexpected request ${call[1]?.method ?? 'GET'} ${call[0]}`)
}

const answerLookup = async (...call: Lookup): Promise<unknown> => {
  const [home, uid] = call
  if (server.failLookup.has(uid)) throw serverError()
  const read = server.stored[uid]
  if (home !== USER_ID || !read) throw notFound()
  return foundAt(read(), `/calendars/${CAL_ID}/${uid}.ics`)
}

export const installServer = (): void => {
  server.hold = null
  server.failure = null
  server.events = objects
  server.stored = storedEvents()
  server.failLookup.clear()
  ;(api as unknown as Mock).mockImplementation(answerApi)
  ;(fetchEventByUid as Mock).mockImplementation(answerLookup)
}

// ---- Events set up by a case -------------------------------------------

// The stored stand-up, cancelled as a whole
export const cancelStoredStandup = (): void => {
  server.stored[STANDUP] = () =>
    calendarObject(
      vevent({
        uid: STANDUP,
        title: 'Daily standup',
        extra: [
          ...stamps({
            tzid: PARIS,
            dtstart: '2026-11-16T10:00:00',
            dtend: '2026-11-16T10:30:00'
          }),
          ['rrule', {}, 'recur', { freq: 'DAILY' }]
        ],
        status: 'CANCELLED'
      }),
      vtimezone()
    )
}

// A weekly all-day series: one occurrence on 23 November as the server
// expands it, the master of 16 November with an exception and two overrides
export const ALL_DAY = 'offsite-1'
export const serveWeeklyOffsite = (): void => {
  const offsite = (extra: Prop[]): unknown =>
    vevent({ uid: ALL_DAY, title: 'Weekly offsite', extra })
  server.events = () => [
    {
      uid: ALL_DAY,
      items: [
        {
          start: Date.UTC(2026, 10, 23),
          end: Date.UTC(2026, 10, 24),
          vevent: offsite(
            dates({
              'recurrence-id': '2026-11-23',
              dtstart: '2026-11-23',
              dtend: '2026-11-24'
            })
          )
        }
      ]
    }
  ]
  server.stored[ALL_DAY] = () =>
    calendarObject(
      offsite([
        ...dates({ dtstart: '2026-11-16', dtend: '2026-11-17' }),
        ['rrule', {}, 'recur', { freq: 'WEEKLY' }],
        ...dates({ exdate: '2026-11-30' })
      ]),
      offsite(
        dates({
          'recurrence-id': '2026-12-07',
          dtstart: '2026-12-08',
          dtend: '2026-12-09'
        })
      ),
      offsite([
        ...dates({
          'recurrence-id': '2026-12-14',
          dtstart: '2026-12-14',
          dtend: '2026-12-15'
        }),
        ['status', {}, 'text', 'CANCELLED']
      ])
    )
}

// A series as the server expands it (one occurrence on 23 November) and as
// it stores it (master of 16 November, 10:00 Paris, with `rule`)
export const serveSeries = ({
  rule,
  extra = []
}: {
  rule: Record<string, unknown>
  extra?: Prop[]
}): void => {
  const uid = 'series-1'
  const title = 'Team series'
  server.events = () => [
    {
      uid,
      items: [
        {
          start: Date.UTC(2026, 10, 23, 9),
          end: Date.UTC(2026, 10, 23, 9, 30),
          vevent: vevent({
            uid,
            title,
            extra: stamps({
              'recurrence-id': '2026-11-23T09:00:00Z',
              dtstart: '2026-11-23T09:00:00Z',
              dtend: '2026-11-23T09:30:00Z'
            })
          })
        }
      ]
    }
  ]
  server.stored[uid] = () =>
    calendarObject(
      vevent({
        uid,
        title,
        extra: [
          ...stamps({
            tzid: PARIS,
            dtstart: '2026-11-16T10:00:00',
            dtend: '2026-11-16T10:30:00'
          }),
          ['rrule', {}, 'recur', rule],
          ...extra
        ]
      }),
      vtimezone()
    )
}

// An all-day event "Offsite" from `first`, to the day after its last day
export const serveAllDay = ({
  first,
  endExclusive
}: {
  first: string
  endExclusive: string
}): void => {
  const uid = 'offsite-2'
  const extra = dates({ dtstart: first, dtend: endExclusive })
  server.events = () => [
    {
      uid,
      items: [
        {
          start: Date.parse(`${first}T00:00:00Z`),
          end: Date.parse(`${endExclusive}T00:00:00Z`),
          vevent: vevent({ uid, title: 'Offsite', extra })
        }
      ]
    }
  ]
  server.stored[uid] = () =>
    calendarObject(vevent({ uid, title: 'Offsite', extra }))
}

// A daily series stored with a DTSTART ending in Z, no TZID and no VTIMEZONE
// (09:00Z from 16 November), with an exception and a moved occurrence
export const UTC_SERIES = 'utc-series-1'
export const serveUtcSeries = (): void => {
  const title = 'UTC series'
  server.events = () => [
    {
      uid: UTC_SERIES,
      items: [
        {
          start: Date.UTC(2026, 10, 23, 9),
          end: Date.UTC(2026, 10, 23, 9, 30),
          vevent: vevent({
            uid: UTC_SERIES,
            title,
            extra: stamps({
              'recurrence-id': '2026-11-23T09:00:00Z',
              dtstart: '2026-11-23T09:00:00Z',
              dtend: '2026-11-23T09:30:00Z'
            })
          })
        }
      ]
    }
  ]
  server.stored[UTC_SERIES] = () =>
    calendarObject(
      vevent({
        uid: UTC_SERIES,
        title,
        extra: [
          ...stamps({
            dtstart: '2026-11-16T09:00:00Z',
            dtend: '2026-11-16T09:30:00Z'
          }),
          ['rrule', {}, 'recur', { freq: 'DAILY' }],
          ...stamps({ exdate: '2026-11-25T09:00:00Z' })
        ]
      }),
      vevent({
        uid: UTC_SERIES,
        title,
        extra: stamps({
          'recurrence-id': '2026-11-22T09:00:00Z',
          dtstart: '2026-11-22T13:00:00Z',
          dtend: '2026-11-22T13:30:00Z'
        })
      })
    )
}
