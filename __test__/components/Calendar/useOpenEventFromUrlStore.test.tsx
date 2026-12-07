import type { Mock } from 'vitest'
import type { ReactNode } from 'react'
import type { AppDispatch } from '@common/app/store'
import { useOpenEventFromUrl } from '@common/components/Calendar/hooks/useOpenEventFromUrl'
import reducer, {
  updateEventLocal
} from '@common/features/Calendars/CalendarSlice'
import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import * as EventDao from '@common/features/Events/EventDao'
import { PENDING_EVENT_UID_KEY } from '@common/features/Events/eventDeepLinkUtils'
import { Calendar } from '@common/types/CalendarTypes'
import { CalendarEvent } from '@common/types/EventsTypes'
import { configureStore } from '@reduxjs/toolkit'
import { renderHook, waitFor } from '@testing-library/react'
import { Provider, useSelector } from 'react-redux'

vi.mock('@common/features/Events/EventDao')

// The UID lookup is not under test: it resolves to the stored occurrence
vi.mock('@common/features/Calendars/CalendarSlice', async importOriginal => {
  const actual =
    await importOriginal<
      typeof import('@common/features/Calendars/CalendarSlice')
    >()
  return {
    ...actual,
    getEventByUid: vi.fn(() => () => ({
      unwrap: () =>
        Promise.resolve({ calId: CAL, events: [{ uid: OCC }] as never })
    }))
  }
})

const CAL = 'bob/cal1'
// The key the parse of the lone occurrence gives, for its copy to replace this one
const OCC = 'weekly/2026-11-11T10:00:00Z'
const URL = '/calendars/bob/cal1/weekly.ics'

// The occurrence as the week load stores it: no rule
const occurrence = {
  uid: OCC,
  recurrenceId: '20261111T100000',
  title: 'Weekly',
  start: '2026-11-11T10:00:00Z',
  end: '2026-11-11T11:00:00Z',
  calId: CAL,
  URL,
  timezone: 'UTC'
} as CalendarEvent

const vevent = (extraProps: VCalComponent[1]): VCalComponent => [
  'vevent',
  [
    ['uid', {}, 'text', 'weekly'],
    ['summary', {}, 'text', 'Weekly'],
    ['dtstart', {}, 'date-time', '2026-11-11T10:00:00Z'],
    ['dtend', {}, 'date-time', '2026-11-11T11:00:00Z'],
    ...extraProps
  ],
  []
]
const recurrenceId: VCalComponent[1][number] = [
  'recurrence-id',
  {},
  'date-time',
  '2026-11-11T10:00:00Z'
]
const series: VCalComponent = [
  'vcalendar',
  [],
  [vevent([['rrule', {}, 'recur', { freq: 'WEEKLY', interval: 1 }]])]
]
// An invitation to this occurrence alone: no master, so no rule to read
const loneOccurrence: VCalComponent = [
  'vcalendar',
  [],
  [vevent([recurrenceId])]
]

type State = { calendars: { list: Record<string, Calendar> } }

const openByDeepLink = () => {
  const store = configureStore({
    reducer: { calendars: reducer },
    preloadedState: {
      calendars: {
        list: {
          [CAL]: {
            id: CAL,
            events: { [OCC]: occurrence }
          } as unknown as Calendar
        },
        templist: {},
        pending: false,
        error: null
      }
    }
  })
  sessionStorage.setItem(PENDING_EVENT_UID_KEY, 'weekly')
  renderHook(
    () =>
      useOpenEventFromUrl({
        userId: 'user1',
        calendars: useSelector((state: State) => state.calendars.list),
        dispatch: store.dispatch as unknown as AppDispatch,
        setEventDisplayedId: vi.fn(),
        setEventDisplayedCalId: vi.fn(),
        setEventDisplayedTemp: vi.fn(),
        setOpenEventDisplay: vi.fn(),
        displayedEventUid: OCC
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <Provider store={store}>{children}</Provider>
      )
    }
  )
  const stored = () => store.getState().calendars.list[CAL].events[OCC]
  return { store, stored }
}

const settle = () => new Promise(resolve => setTimeout(resolve, 50))

describe('useOpenEventFromUrl with the real getEvent reducer', () => {
  beforeEach(() => vi.mocked(EventDao.fetchEvent).mockReset())
  afterEach(() => sessionStorage.clear())

  it('reads only once an occurrence the full read leaves without a rule', async () => {
    ;(EventDao.fetchEvent as Mock).mockResolvedValue(loneOccurrence)
    const { stored } = openByDeepLink()

    await waitFor(() => expect(EventDao.fetchEvent).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(stored()).not.toBe(occurrence))
    await settle()

    // the reducer wrote a new copy, still without a rule: no read for it
    expect(stored().repetition).toBeUndefined()
    expect(EventDao.fetchEvent).toHaveBeenCalledTimes(1)
  })

  it('reads again a copy the week load stores before the read returns', async () => {
    let answer = (): void => undefined
    ;(EventDao.fetchEvent as Mock)
      .mockReturnValueOnce(
        new Promise(resolve => {
          answer = () => resolve(series)
        })
      )
      .mockResolvedValue(series)
    const { store, stored } = openByDeepLink()
    await waitFor(() => expect(EventDao.fetchEvent).toHaveBeenCalledTimes(1))

    // Right after the fulfilled reducer wrote the rule, before unwrap()
    // returns, the week load stores the occurrence without it again
    const unsubscribe = store.subscribe(() => {
      if (!stored()?.repetition) return
      unsubscribe()
      store.dispatch(updateEventLocal({ calId: CAL, event: { ...occurrence } }))
    })
    answer()

    await waitFor(() => expect(EventDao.fetchEvent).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(stored().repetition?.freq).toBe('weekly'))
    await settle()
    expect(EventDao.fetchEvent).toHaveBeenCalledTimes(2)
  })
})
