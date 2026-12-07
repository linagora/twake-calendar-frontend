import { useOpenEventFromUrl } from '@common/components/Calendar/hooks/useOpenEventFromUrl'
import { PENDING_EVENT_UID_KEY } from '@common/features/Events/eventDeepLinkUtils'
import type { AppDispatch } from '@common/app/store'
import type { Calendar } from '@common/types/CalendarTypes'
import { renderHook, waitFor } from '@testing-library/react'

vi.mock('@common/features/Calendars/CalendarSlice', () => ({
  getEventByUid: vi.fn((arg: unknown) => ({ type: 'getEventByUid', arg })),
  getEvent: vi.fn((arg: unknown) => ({ type: 'getEvent', arg }))
}))

const calendars = {
  'team1/team1': { id: 'team1/team1' },
  'alice/alice': { id: 'alice/alice' }
} as unknown as Record<string, Calendar>

const setup = (
  uid: string | null,
  { calId, foundIn = 'team1/team1' }: { calId?: string; foundIn?: string } = {}
) => {
  const dispatch = vi.fn((thunk: unknown) => {
    void thunk
    return {
      unwrap: () => Promise.resolve({ calId: foundIn, events: [{ uid: 'e1' }] })
    }
  }) as unknown as AppDispatch
  const setOpenEventDisplay = vi.fn()
  const setEventDisplayedId = vi.fn()
  const hook = renderHook(
    ({ uid }: { uid: string | null }) =>
      useOpenEventFromUrl({
        userId: 'user1',
        calendars,
        dispatch,
        setEventDisplayedId,
        setEventDisplayedCalId: vi.fn(),
        setEventDisplayedTemp: vi.fn(),
        setOpenEventDisplay,
        uid,
        calId
      }),
    { initialProps: { uid } }
  )
  return { ...hook, dispatch, setOpenEventDisplay, setEventDisplayedId }
}

describe('useOpenEventFromUrl on the embed route', () => {
  afterEach(() => sessionStorage.clear())

  it('opens the event of the route, not the one a deep link saved', async () => {
    sessionStorage.setItem(PENDING_EVENT_UID_KEY, 'other')
    const { setOpenEventDisplay, setEventDisplayedId } = setup('e1')

    await waitFor(() => expect(setOpenEventDisplay).toHaveBeenCalledWith(true))
    expect(setEventDisplayedId).toHaveBeenCalledWith('e1')
    expect(sessionStorage.getItem(PENDING_EVENT_UID_KEY)).toBe('other')
  })

  it('opens the same event again once the route left it', async () => {
    const { rerender, dispatch } = setup('e1')
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1))

    rerender({ uid: 'e1' })
    expect(dispatch).toHaveBeenCalledTimes(1)

    rerender({ uid: null })
    rerender({ uid: 'e1' })
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(2))
  })

  it('does not open an event of another calendar', async () => {
    const { dispatch, setOpenEventDisplay } = setup('e1', {
      calId: 'team1/team1',
      foundIn: 'alice/alice'
    })

    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(setOpenEventDisplay).not.toHaveBeenCalled()
  })

  it('leaves the deep link of the full page alone on the bare route', async () => {
    sessionStorage.setItem(PENDING_EVENT_UID_KEY, 'other')
    const { dispatch } = setup(null)

    await new Promise(resolve => setTimeout(resolve, 0))
    expect(dispatch).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(PENDING_EVENT_UID_KEY)).toBe('other')
  })
})

describe('useOpenEventFromUrl on a recurring event deep link', () => {
  const OCC = 'series1/20261209T090000Z'
  const CAL = 'alice/alice'
  const withEvent = (event: Record<string, unknown>, uid = OCC) =>
    ({
      [CAL]: {
        id: CAL,
        events: {
          [uid]: {
            uid,
            calId: CAL,
            ...(uid === OCC && { recurrenceId: '20261209T090000Z' }),
            ...event
          }
        }
      }
    }) as unknown as Record<string, Calendar>

  const FULL = { repetition: { freq: 'daily' }, timezone: 'Europe/Paris' }

  const openByDeepLink = async (
    initial: Record<string, Calendar>,
    {
      uid = OCC,
      read = () => Promise.resolve(FULL),
      onGetEvent,
      onRender
    }: {
      uid?: string
      // What the full read gives: the event the server returns, or a failure
      read?: () => Promise<Record<string, unknown>>
      onGetEvent?: () => void
      onRender?: (hook: { rerender: (props: never) => void }) => void
    } = {}
  ) => {
    sessionStorage.setItem(PENDING_EVENT_UID_KEY, uid.split('/')[0])
    const dispatch = vi.fn((action: unknown) => {
      const { type } = action as { type: string }
      if (type === 'getEvent') {
        onGetEvent?.()
        return {
          unwrap: async () => ({
            calId: CAL,
            event: { uid, calId: CAL, ...(await read()) }
          })
        }
      }
      return {
        unwrap: () => Promise.resolve({ calId: CAL, events: [{ uid }] })
      }
    }) as unknown as AppDispatch
    const setOpenEventDisplay = vi.fn()
    const hook = renderHook(
      ({
        calendars,
        displayedEventUid = uid
      }: {
        calendars: Record<string, Calendar>
        displayedEventUid?: string | null
      }) =>
        useOpenEventFromUrl({
          userId: 'user1',
          calendars,
          dispatch,
          setEventDisplayedId: vi.fn(),
          setEventDisplayedCalId: vi.fn(),
          setEventDisplayedTemp: vi.fn(),
          setOpenEventDisplay,
          displayedEventUid
        } as Parameters<typeof useOpenEventFromUrl>[0]),
      {
        initialProps: { calendars: initial } as {
          calendars: Record<string, Calendar>
          displayedEventUid?: string | null
        }
      }
    )
    onRender?.(hook)
    await waitFor(() => expect(setOpenEventDisplay).toHaveBeenCalledWith(true))
    const rereads = () =>
      (dispatch as unknown as ReturnType<typeof vi.fn>).mock.calls.filter(
        ([a]) => (a as { type: string }).type === 'getEvent'
      )
    return { ...hook, rereads }
  }

  afterEach(() => sessionStorage.clear())

  it('reads the event again when the week load replaces it without its series rule', async () => {
    const full = { repetition: { freq: 'daily' }, timezone: 'Europe/Paris' }
    const { rerender, rereads } = await openByDeepLink(withEvent(full))
    expect(rereads()).toHaveLength(0)

    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })

    await waitFor(() => expect(rereads()).toHaveLength(1))
    expect(rereads()[0][0]).toMatchObject({
      arg: { uid: OCC, calId: CAL }
    })
  })

  it('reads the event again when it opens already lacking its series rule', async () => {
    const { rereads } = await openByDeepLink(
      withEvent({ timezone: 'Europe/Paris' })
    )

    await waitFor(() => expect(rereads()).toHaveLength(1))
  })

  it('reads the event again when it lacks its original timezone', async () => {
    const { rereads } = await openByDeepLink(
      withEvent({ repetition: { freq: 'daily' } })
    )

    await waitFor(() => expect(rereads()).toHaveLength(1))
  })

  it('does not read again an event that has its series rule and timezone', async () => {
    const full = { repetition: { freq: 'daily' }, timezone: 'Europe/Paris' }
    const { rerender, rereads } = await openByDeepLink(withEvent(full))

    rerender({ calendars: withEvent(full) })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(rereads()).toHaveLength(0)
  })

  it('does not read the event again once its preview is closed', async () => {
    const full = { repetition: { freq: 'daily' }, timezone: 'Europe/Paris' }
    const { rerender, rereads } = await openByDeepLink(withEvent(full))

    rerender({ calendars: withEvent(full), displayedEventUid: null })
    rerender({
      calendars: withEvent({ timezone: 'Europe/Paris' }),
      displayedEventUid: null
    })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(rereads()).toHaveLength(0)
  })

  it('does not read the event again while the preview shows another event', async () => {
    const full = { repetition: { freq: 'daily' }, timezone: 'Europe/Paris' }
    const { rerender, rereads } = await openByDeepLink(withEvent(full))

    rerender({
      calendars: withEvent({ timezone: 'Europe/Paris' }),
      displayedEventUid: 'other-event'
    })
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(rereads()).toHaveLength(0)
  })

  // getEvent's reducer writes a new store object even when the full read
  // brings no rule: the next render sees that object, as the page does
  const openWithStore = async (
    event: Record<string, unknown>,
    uid?: string
  ) => {
    let rerender: (props: never) => void = () => undefined
    return openByDeepLink(withEvent(event, uid), {
      uid,
      read: () => Promise.resolve(event),
      onRender: hook => (rerender = hook.rerender),
      onGetEvent: () =>
        queueMicrotask(() =>
          rerender({ calendars: withEvent(event, uid) } as never)
        )
    })
  }

  it('reads only once an occurrence the full read leaves without a rule', async () => {
    // Invited to this occurrence alone: no master gives it a rule
    const { rereads } = await openWithStore({ timezone: 'Europe/Paris' })

    await waitFor(() => expect(rereads()).toHaveLength(1))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(rereads()).toHaveLength(1)
  })

  it('reads only once an event the full read leaves without a timezone', async () => {
    const { rereads } = await openWithStore({
      repetition: { freq: 'daily' }
    })

    await waitFor(() => expect(rereads()).toHaveLength(1))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(rereads()).toHaveLength(1)
  })

  it('does not read a one-off event whose UID holds a slash', async () => {
    const { rereads } = await openWithStore({ timezone: 'Europe/Paris' }, 'a/b')

    await new Promise(resolve => setTimeout(resolve, 20))
    expect(rereads()).toHaveLength(0)
  })

  const settle = () => new Promise(resolve => setTimeout(resolve, 20))

  it('reads again when the week load drops the rule a full read gave', async () => {
    const { rerender, rereads } = await openByDeepLink(
      withEvent({ timezone: 'Europe/Paris' })
    )
    await waitFor(() => expect(rereads()).toHaveLength(1))
    await settle()

    rerender({ calendars: withEvent(FULL) })
    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })

    await waitFor(() => expect(rereads()).toHaveLength(2))
  })

  it('reads again when the week load drops the rule before the read result shows', async () => {
    const { rerender, rereads } = await openByDeepLink(
      withEvent({ timezone: 'Europe/Paris' })
    )
    await waitFor(() => expect(rereads()).toHaveLength(1))
    await settle()

    // the copy the read wrote is replaced before a render shows it
    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })

    await waitFor(() => expect(rereads()).toHaveLength(2))
  })

  it('reads again a copy the week load stored before the read ended', async () => {
    let finish = (): void => undefined
    const { rerender, rereads } = await openByDeepLink(
      withEvent({ timezone: 'Europe/Paris' }),
      {
        read: () =>
          new Promise(resolve => {
            finish = () => resolve(FULL)
          })
      }
    )
    await waitFor(() => expect(rereads()).toHaveLength(1))

    // the copy the read wrote, then the week load's, both before unwrap ends
    rerender({ calendars: withEvent(FULL) })
    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })
    await settle()
    expect(rereads()).toHaveLength(1)
    finish()

    await waitFor(() => expect(rereads()).toHaveLength(2))
  })

  it('reads again for a rule the week load drops when the read gave no zone', async () => {
    const { rerender, rereads } = await openByDeepLink(
      withEvent({ repetition: { freq: 'daily' } }),
      { read: () => Promise.resolve({ repetition: { freq: 'daily' } }) }
    )
    await waitFor(() => expect(rereads()).toHaveLength(1))
    await settle()

    rerender({ calendars: withEvent({ repetition: { freq: 'daily' } }) })
    await settle()
    expect(rereads()).toHaveLength(1)

    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })
    await waitFor(() => expect(rereads()).toHaveLength(2))
  })

  it('reads again a later copy of the event after a failed read', async () => {
    const { rerender, rereads } = await openByDeepLink(
      withEvent({ timezone: 'Europe/Paris' }),
      { read: () => Promise.reject(new Error('503')) }
    )
    await waitFor(() => expect(rereads()).toHaveLength(1))
    // the failure leaves the stored copy as it was: no new read for it
    await settle()
    expect(rereads()).toHaveLength(1)

    rerender({ calendars: withEvent({ timezone: 'Europe/Paris' }) })

    await waitFor(() => expect(rereads()).toHaveLength(2))
    await settle()
    expect(rereads()).toHaveLength(2)
  })
})
