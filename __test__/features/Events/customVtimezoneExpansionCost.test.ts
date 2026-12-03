import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { parseFetchedEvent } from '@common/features/Events/transformers/parseFetchedEvent'
import { CalendarEvent } from '@common/types/EventsTypes'
import {
  readWallClock,
  storedTimezone,
  withStoredTimezones
} from '@common/utils/timezone'
import {
  MAX_EXPANSION_COST,
  vtimezoneExpansionCost
} from '@common/utils/vtimezoneExpansionCost'
import ICAL from 'ical.js'

const CUSTOM_ZONE = 'Custom'

const vtimezoneLines = (tzid: string, observances: string[][]): string[] => [
  'BEGIN:VTIMEZONE',
  `TZID:${tzid}`,
  ...observances.flatMap(lines => [
    'BEGIN:STANDARD',
    ...lines,
    'TZOFFSETFROM:+0200',
    'TZOFFSETTO:+0100',
    'END:STANDARD'
  ]),
  'END:VTIMEZONE'
]

const ics = (vtimezones: string[][]): string =>
  [
    'BEGIN:VCALENDAR',
    ...vtimezones.flat(),
    'BEGIN:VEVENT',
    'UID:event-uid-1',
    `DTSTART;TZID=${CUSTOM_ZONE}:20260908T100000`,
    `DTEND;TZID=${CUSTOM_ZONE}:20260908T110000`,
    'SUMMARY:Sync',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n')

const event = {
  uid: 'event-uid-1',
  calId: 'u1/cal1',
  URL: '/calendars/u1/cal1/event-uid-1.ics',
  start: '',
  attendee: []
} as unknown as CalendarEvent

const vtimezonesOf = (jcal: VCalComponent): VCalComponent[] =>
  (jcal[2] as VCalComponent[]).filter(([name]) => name === 'vtimezone')

const costOf = (observances: string[][]): number =>
  vtimezoneExpansionCost(
    new ICAL.Component(
      ICAL.parse(vtimezoneLines(CUSTOM_ZONE, observances).join('\r\n'))
    )
  )

const OUTLOOK_OBSERVANCE = [
  'DTSTART:16010101T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU'
]

describe('a VTIMEZONE too costly to expand', () => {
  const costly: string[][] = [
    ['DTSTART:16010101T000000', 'RRULE:FREQ=SECONDLY'],
    ['DTSTART:16010101T000000', 'RRULE:FREQ=MINUTELY'],
    ['DTSTART:16010101T000000', 'RRULE:FREQ=HOURLY;COUNT=2'],
    ['DTSTART:16010101T000000', 'RRULE:FREQ=YEARLY;BYHOUR=1,2'],
    ['DTSTART:16010101T000000', 'RRULE:FREQ=DAILY'],
    ['DTSTART:00010101T000000', 'RRULE:FREQ=YEARLY;BYDAY=MO,TU'],
    // A rule whose BY parts never match: ical.js steps through the days, or
    // searches the years, for a candidate that never comes, whatever its
    // COUNT
    [
      'DTSTART:20200101T000000',
      'RRULE:FREQ=DAILY;INTERVAL=4;BYMONTH=2;BYMONTHDAY=30'
    ],
    [
      'DTSTART:20200101T000000',
      'RRULE:FREQ=DAILY;COUNT=10;BYMONTH=4;BYMONTHDAY=31'
    ],
    ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=30'],
    [
      'DTSTART:20200101T000000',
      'RRULE:FREQ=YEARLY;BYMONTH=2;BYDAY=SU;BYMONTHDAY=30'
    ],
    [
      'DTSTART:20200101T000000',
      'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=1SU;BYMONTHDAY=20'
    ],
    ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=6SU'],
    [
      'DTSTART:20200101T000000',
      'RRULE:FREQ=YEARLY;BYMONTH=3;BYSETPOS=40;BYDAY=SU'
    ],
    ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;BYYEARDAY=60'],
    ['DTSTART:20200101T000000', 'RRULE:FREQ=MONTHLY;BYDAY=-1SU'],
    // Every RRULE of the observance is expanded
    [
      'DTSTART:16010101T030000',
      'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
      'RRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30'
    ],
    // Expanded from nothing to start from
    ['RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU'],
    // A COUNT that is no number of occurrences
    ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;COUNT=-1000000'],
    ['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;COUNT=0'],
    // A negative COUNT does not pay for another rule
    [
      'DTSTART:00010101T000000',
      'RRULE:FREQ=YEARLY;BYMONTH=1,2,3,4,5,6,7,8,9,10,11,12;BYDAY=MO,TU,WE,TH,FR,SA,SU',
      'RRULE:FREQ=YEARLY;COUNT=-1000000'
    ]
  ]

  it.each(costly)('is refused before ical.js expands it: %s %s', (...lines) => {
    const jcal = ICAL.parse(ics([vtimezoneLines(CUSTOM_ZONE, [lines])]))
    const started = Date.now()

    const parsed = parseFetchedEvent(event, jcal)

    expect(Date.now() - started).toBeLessThan(1000)
    expect(parsed.title).toBe('Sync')
    // Read like a TZID without a VTIMEZONE
    expect(new Date(parsed.start).toISOString()).toBe(
      '2026-09-08T10:00:00.000Z'
    )
    withStoredTimezones(vtimezonesOf(jcal), () => {
      expect(storedTimezone(CUSTOM_ZONE)).toBeUndefined()
    })
  })

  // The parser of ical.js collapses repeated values and refuses impossible
  // ones, but a jCal object is read as written
  it.each([
    ['a repeated month', { bymonth: [3, 3], byday: '-1SU' }],
    ['a repeated day', { bymonth: 3, byday: 'SU', bymonthday: [8, 8] }],
    ['a repeated weekday', { bymonth: 3, byday: ['SU', 'SU'] }],
    [
      'many repeated values',
      {
        bymonth: Array(10_000).fill(2),
        bymonthday: Array(10_000).fill(30)
      }
    ],
    ['month 13', { bymonth: 13 }],
    ['day 32', { bymonth: 3, bymonthday: 32 }],
    ['day 0', { bymonth: 3, bymonthday: 0 }],
    ['a sixth Sunday', { bymonth: 3, byday: '6SU' }]
  ])('is refused when read from jCal: %s', (_, rule) => {
    const vtimezone = new ICAL.Component([
      'vtimezone',
      [['tzid', {}, 'text', CUSTOM_ZONE]],
      [
        [
          'standard',
          [
            ['dtstart', {}, 'date-time', '2020-01-01T00:00:00'],
            ['rrule', {}, 'recur', { freq: 'YEARLY', ...rule }],
            ['tzoffsetfrom', {}, 'utc-offset', '+02:00'],
            ['tzoffsetto', {}, 'utc-offset', '+01:00']
          ],
          []
        ]
      ]
    ])
    const started = Date.now()

    expect(vtimezoneExpansionCost(vtimezone)).toBe(Infinity)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('counts the zones of the object against one budget', () => {
    const affordable = Math.floor(
      MAX_EXPANSION_COST / costOf([OUTLOOK_OBSERVANCE])
    )
    const zones = Array.from({ length: affordable + 1 }, (_, index) =>
      vtimezoneLines(`Zone ${index}`, [OUTLOOK_OBSERVANCE])
    )
    const jcal = ICAL.parse(ics(zones))

    withStoredTimezones(vtimezonesOf(jcal), () => {
      expect(storedTimezone('Zone 0')).toBeDefined()
      expect(storedTimezone(`Zone ${affordable - 1}`)).toBeDefined()
      expect(storedTimezone(`Zone ${affordable}`)).toBeUndefined()
    })
  })
})

describe('a VTIMEZONE cheap to expand', () => {
  it('still registers the zone of Outlook', () => {
    const jcal = ICAL.parse(
      ics([
        vtimezoneLines(CUSTOM_ZONE, [
          OUTLOOK_OBSERVANCE,
          ['DTSTART:16010101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU']
        ])
      ])
    )

    const parsed = parseFetchedEvent(event, jcal)

    expect(new Date(parsed.start).toISOString()).toBe(
      '2026-09-08T09:00:00.000Z'
    )
  })

  it.each([
    ['the last Sunday of October', 'FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU'],
    ['the second Sunday of March', 'FREQ=YEARLY;BYMONTH=3;BYDAY=2SU'],
    [
      'the Sunday from the 8th to the 14th',
      'FREQ=YEARLY;BYMONTH=3;BYDAY=SU;BYMONTHDAY=8,9,10,11,12,13,14'
    ],
    [
      'the Friday before the last Sunday',
      'FREQ=YEARLY;BYMONTH=3;BYDAY=FR;BYMONTHDAY=23,24,25,26,27,28,29'
    ],
    ['a fifth Sunday, some years', 'FREQ=YEARLY;BYMONTH=3;BYDAY=5SU'],
    ['a day of the month', 'FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=21'],
    ['the day of DTSTART', 'FREQ=YEARLY'],
    ['the day of DTSTART in a month', 'FREQ=YEARLY;BYMONTH=4'],
    ['until a year', 'FREQ=YEARLY;BYMONTH=4;BYDAY=1SU;UNTIL=20100101T000000Z']
  ])('accepts the rule of a real zone: %s', (_, rule) => {
    expect(costOf([['DTSTART:16010401T030000', `RRULE:${rule}`]])).toBeLessThan(
      MAX_EXPANSION_COST
    )
  })

  it('counts a yearly rule by its COUNT and its days', () => {
    expect(
      costOf([['DTSTART:20200101T000000', 'RRULE:FREQ=YEARLY;COUNT=10']])
    ).toBe(10)
    expect(
      costOf([
        [
          'DTSTART:20000101T000000',
          'RRULE:FREQ=YEARLY;BYMONTH=3,10;BYDAY=-1SU;UNTIL=20091231T000000Z'
        ]
      ])
    ).toBe(20)
  })

  it('counts every RDATE', () => {
    expect(
      costOf([
        [
          'DTSTART:20200101T000000',
          'RDATE:20210101T000000,20220101T000000',
          'RDATE:20230101T000000'
        ]
      ])
    ).toBe(3)
  })

  it('reads an instant past the covered years without expanding to it', () => {
    const jcal = ICAL.parse(
      ics([vtimezoneLines(CUSTOM_ZONE, [OUTLOOK_OBSERVANCE])])
    )

    withStoredTimezones(vtimezonesOf(jcal), () => {
      const coverage = vi.spyOn(
        ICAL.Timezone.prototype as unknown as {
          _ensureCoverage: (year: number) => void
        },
        '_ensureCoverage'
      )

      expect(
        readWallClock('9999-01-15T10:00:00', CUSTOM_ZONE).toISOString()
      ).toBe('9999-01-15T09:00:00.000Z')
      expect(Math.max(...coverage.mock.calls.map(([year]) => year))).toBe(2200)
      coverage.mockRestore()
    })
  })
})
