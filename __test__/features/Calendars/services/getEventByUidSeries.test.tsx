import type { Mock } from 'vitest'
import * as CalendarDAO from '@common/features/Calendars/CalendarDAO'
import reducer, {
  getCalendarDetail,
  getEventByUid
} from '@common/features/Calendars/CalendarSlice'
import { CalendarItem } from '@common/features/Calendars/types/CalendarData'
import { extractCalendarEvents } from '@common/features/Calendars/utils/extractCalendarEvents'
import { Calendar } from '@common/types/CalendarTypes'
import { configureStore } from '@reduxjs/toolkit'

vi.mock('@common/features/Calendars/CalendarDAO', async () => ({
  ...(await vi.importActual('@common/features/Calendars/CalendarDAO')),
  fetchEventByUid: vi.fn()
}))

const CAL_ID = 'dave/dave'
const UID = 'series1'
const FIRST_OCCURRENCE = `${UID}/2027-01-25T02:00:00Z`

const calendar: Calendar = {
  id: CAL_ID,
  name: CAL_ID,
  link: `/calendars/${CAL_ID}.json`,
  owner: { firstname: 'Dave', emails: ['dave@example.com'] },
  color: { light: '#006BD8', dark: '#FFF' },
  visibility: 'private',
  events: {}
}

const tzid = { tzid: 'Europe/Paris' }

const master = (extraProps: unknown[][] = []): unknown[] => [
  'vevent',
  [
    ['uid', {}, 'text', UID],
    ['summary', {}, 'text', 'QA Dup two'],
    ['dtstart', tzid, 'date-time', '2027-01-25T03:00:00'],
    ['dtend', tzid, 'date-time', '2027-01-25T04:00:00'],
    ['rrule', {}, 'recur', { freq: 'DAILY', count: 5 }],
    ...extraProps
  ],
  []
]

const override = (
  recurrenceId: string,
  start: string,
  end: string,
  extraProps: unknown[][] = []
) => [
  'vevent',
  [
    ['uid', {}, 'text', UID],
    ['summary', {}, 'text', 'QA Dup two (moved)'],
    ['recurrence-id', tzid, 'date-time', recurrenceId],
    ['dtstart', tzid, 'date-time', start],
    ['dtend', tzid, 'date-time', end],
    ...extraProps
  ],
  []
]

const SECOND_OCCURRENCE = `${UID}/2027-01-26T02:00:00Z`
const secondOverride = () =>
  override('2027-01-26T03:00:00', '2027-01-26T05:00:00', '2027-01-26T06:00:00')
const firstOverride = (extraProps: unknown[][] = []) =>
  override(
    '2027-01-25T03:00:00',
    '2027-01-25T07:00:00',
    '2027-01-25T08:00:00',
    extraProps
  )

const lookedUpUids = async (vevents: unknown[]) => {
  fetchEventByUid.mockResolvedValue(found(vevents))
  const result = await storeFactory()
    .dispatch(getEventByUid({ userId: 'dave', uid: UID }))
    .unwrap()
  return result?.events.map(event => event.uid)
}

const item = (vevents: unknown[]): CalendarItem =>
  ({
    _links: { self: { href: `/calendars/${CAL_ID}/${UID}.ics` } },
    etag: '"1"',
    status: 200,
    data: ['vcalendar', [], vevents]
  }) as unknown as CalendarItem

const found = (vevents: unknown[]) => ({
  _embedded: { 'dav:item': [item(vevents)] }
})

// The first occurrence as the expanded REPORT of the period loader sends it
const expandedFirstOccurrence = item([
  [
    'vevent',
    [
      ['uid', {}, 'text', UID],
      ['summary', {}, 'text', 'QA Dup two'],
      ['recurrence-id', {}, 'date-time', '2027-01-25T02:00:00Z'],
      ['dtstart', {}, 'date-time', '2027-01-25T02:00:00Z'],
      ['dtend', {}, 'date-time', '2027-01-25T03:00:00Z']
    ],
    []
  ]
])

const storeFactory = () =>
  configureStore({
    reducer: { calendars: reducer },
    preloadedState: {
      calendars: {
        list: { [CAL_ID]: calendar },
        templist: {},
        pending: false,
        error: null
      }
    }
  })

const fetchEventByUid = CalendarDAO.fetchEventByUid as Mock

const storedKeys = (store: ReturnType<typeof storeFactory>) =>
  Object.keys(store.getState().calendars.list[CAL_ID].events)

describe('getEventByUid on a recurring series', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('stores the series master as its first occurrence, not under its bare uid', async () => {
    fetchEventByUid.mockResolvedValue(found([master()]))
    const store = storeFactory()

    await store.dispatch(getEventByUid({ userId: 'dave', uid: UID }))

    expect(storedKeys(store)).toEqual([FIRST_OCCURRENCE])
    const stored =
      store.getState().calendars.list[CAL_ID].events[FIRST_OCCURRENCE]
    expect(stored.recurrenceId).toBe('2027-01-25T02:00:00Z')
    expect(stored.repetition?.freq).toBe('daily')
    expect(stored.title).toBe('QA Dup two')
  })

  it('leaves a single event once the period loader brings the first occurrence', async () => {
    fetchEventByUid.mockResolvedValue(found([master()]))
    const store = storeFactory()
    await store.dispatch(getEventByUid({ userId: 'dave', uid: UID }))

    store.dispatch(
      getCalendarDetail.fulfilled(
        {
          calId: CAL_ID,
          events: extractCalendarEvents(expandedFirstOccurrence, {
            cal: calendar,
            color: calendar.color
          })
        },
        'req',
        { calId: CAL_ID, match: { start: '', end: '' } }
      )
    )

    expect(storedKeys(store)).toEqual([FIRST_OCCURRENCE])
  })

  it('returns the first occurrence first, for a deep link to the series to open it', async () => {
    fetchEventByUid.mockResolvedValue(
      found([
        override(
          '2027-01-26T03:00:00',
          '2027-01-26T05:00:00',
          '2027-01-26T06:00:00'
        ),
        master()
      ])
    )
    const store = storeFactory()

    const result = await store
      .dispatch(getEventByUid({ userId: 'dave', uid: UID }))
      .unwrap()

    expect(result?.events.map(event => event.uid)).toEqual([
      FIRST_OCCURRENCE,
      `${UID}/2027-01-26T02:00:00Z`
    ])
  })

  it('keeps the override of the first occurrence rather than the master', async () => {
    fetchEventByUid.mockResolvedValue(
      found([
        master(),
        override(
          '2027-01-25T03:00:00',
          '2027-01-25T07:00:00',
          '2027-01-25T08:00:00'
        )
      ])
    )
    const store = storeFactory()

    await store.dispatch(getEventByUid({ userId: 'dave', uid: UID }))

    expect(storedKeys(store)).toEqual([FIRST_OCCURRENCE])
    expect(
      store.getState().calendars.list[CAL_ID].events[FIRST_OCCURRENCE].title
    ).toBe('QA Dup two (moved)')
  })

  it('returns the override of the first occurrence first', async () => {
    expect(
      await lookedUpUids([master(), secondOverride(), firstOverride()])
    ).toEqual([FIRST_OCCURRENCE, SECOND_OCCURRENCE])
  })

  it('returns a canceled first occurrence last, for a deep link not to open it', async () => {
    expect(
      await lookedUpUids([
        master(),
        firstOverride([['status', {}, 'text', 'CANCELLED']]),
        secondOverride()
      ])
    ).toEqual([SECOND_OCCURRENCE, FIRST_OCCURRENCE])
  })

  it('does not draw the master on its first occurrence when it is excluded', async () => {
    fetchEventByUid.mockResolvedValue(
      found([master([['exdate', tzid, 'date-time', '2027-01-25T03:00:00']])])
    )
    const store = storeFactory()

    await store.dispatch(getEventByUid({ userId: 'dave', uid: UID }))

    expect(storedKeys(store)).toEqual([])
  })

  it.each([
    ['present', [master()]],
    [
      'excluded',
      [master([['exdate', tzid, 'date-time', '2027-01-25T03:00:00']])]
    ],
    ['overridden', [master(), firstOverride()]]
  ])(
    'returns the master under its bare uid, asked as stored, when the first occurrence is %s',
    async (_, vevents) => {
      fetchEventByUid.mockResolvedValue(found(vevents))

      const result = await storeFactory()
        .dispatch(getEventByUid({ userId: 'dave', uid: UID, asStored: true }))
        .unwrap()

      const stored = result?.events.find(event => event.uid === UID)
      expect(stored?.recurrenceId).toBeUndefined()
      expect(stored?.repetition?.freq).toBe('daily')
    }
  )

  it('stores a non recurring event under its uid', async () => {
    fetchEventByUid.mockResolvedValue(
      found([
        [
          'vevent',
          [
            ['uid', {}, 'text', UID],
            ['summary', {}, 'text', 'Single'],
            ['dtstart', tzid, 'date-time', '2027-01-25T03:00:00'],
            ['dtend', tzid, 'date-time', '2027-01-25T04:00:00']
          ],
          []
        ]
      ])
    )
    const store = storeFactory()

    await store.dispatch(getEventByUid({ userId: 'dave', uid: UID }))

    expect(storedKeys(store)).toEqual([UID])
  })
})
