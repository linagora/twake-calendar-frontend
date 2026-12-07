import { useCallback, useEffect, useRef } from 'react'
import { AppDispatch } from '@common/app/store'
import {
  getEvent,
  getEventByUid
} from '@common/features/Calendars/CalendarSlice'
import {
  lacksOriginalTimezone,
  lacksSeriesRepetition
} from '@common/features/Calendars/utils/needsFullRead'
import { CalendarEvent } from '@common/types/EventsTypes'
import { PENDING_EVENT_UID_KEY } from '@common/features/Events/eventDeepLinkUtils'
import { Calendar } from '@common/types/CalendarTypes'

interface UseOpenEventFromUrlProps {
  userId: string
  calendars: Record<string, Calendar>
  dispatch: AppDispatch
  setEventDisplayedId: (id: string) => void
  setEventDisplayedCalId: (calId: string) => void
  setEventDisplayedTemp: (temp: boolean) => void
  setOpenEventDisplay: (open: boolean) => void
  // The event of the embed route (null: the route shows none), in place of the
  // one a deep link of the full page saved, which the embed leaves alone
  uid?: string | null
  // The calendar of the embed route: its event is looked up there only
  calId?: string
  // The uid the preview shows (null/undefined: closed); the series rule is
  // read again only while the preview still shows the opened event
  displayedEventUid?: string | null
}

// What the last full read of the opened event came back without: the server
// has none to give (an occurrence the user was invited to alone has no master
// to carry a rule), so reading again for it would only loop
type Unreadable = { rule: boolean; zone: boolean }

// `seen`: the stored event the hook last looked at; `reading`: a full read of
// the opened event is under way; `deferred`: a copy was stored meanwhile
type OpenedEvent = {
  calId: string
  uid: string
  seen?: CalendarEvent
  reading: boolean
  deferred: boolean
  unreadable: Unreadable
}

// The opened event as the store holds it now, when it lacks something a full
// read can give
function eventToReread(
  opened: OpenedEvent,
  calendars: Record<string, Calendar>
): CalendarEvent | undefined {
  const event = calendars[opened.calId]?.events?.[opened.uid]
  if (!event || event === opened.seen) return undefined
  opened.seen = event
  // Left for the end of the read under way, which tells what it can give
  if (opened.reading) {
    opened.deferred = true
    return undefined
  }
  const lacksRule = lacksSeriesRepetition(event) && !opened.unreadable.rule
  const lacksZone = lacksOriginalTimezone(event) && !opened.unreadable.zone
  return lacksRule || lacksZone ? event : undefined
}

/**
 * Keeps the series rule of the event a deep link opened. The week load may
 * land after getEventByUid and replace the event with a copy without its rule:
 * the event is read in full again while the preview still shows it, once per
 * stored copy lacking a rule or zone the server has. Returns `track`, to call
 * once the event is opened.
 */
function useRereadOpenedEvent(
  calendars: Record<string, Calendar>,
  displayedEventUid: string | null | undefined,
  dispatch: AppDispatch
): (calId: string, uid: string) => void {
  const openedRef = useRef<OpenedEvent | null>(null)
  const calendarsRef = useRef(calendars)

  const readInFull = useCallback(
    async (opened: OpenedEvent, event: CalendarEvent): Promise<void> => {
      opened.reading = true
      try {
        const { event: read } = await dispatch(getEvent(event)).unwrap()
        opened.unreadable = {
          rule: read.repetition === undefined,
          zone: !read.timezone
        }
      } catch {
        // The thunk reports the failure; the next copy of the event the
        // store receives is read again
      } finally {
        opened.reading = false
      }
    },
    [dispatch]
  )

  const rereadOpened = useCallback((): void => {
    const check = async (): Promise<void> => {
      const opened = openedRef.current
      const event = opened && eventToReread(opened, calendarsRef.current)
      if (!opened || !event) return
      await readInFull(opened, event)
      // A copy stored during the read, such as the week load's, may lack
      // what the read gave: look at the stored copy again
      if (!opened.deferred || openedRef.current !== opened) return
      opened.deferred = false
      opened.seen = undefined
      await check()
    }
    void check()
  }, [readInFull])

  useEffect(() => {
    calendarsRef.current = calendars
    // The preview closed or shows another event: tracking ends
    if (openedRef.current && displayedEventUid !== openedRef.current.uid) {
      openedRef.current = null
    }
    rereadOpened()
  }, [calendars, displayedEventUid, rereadOpened])

  return useCallback(
    (calId: string, uid: string): void => {
      openedRef.current = {
        calId,
        uid,
        reading: false,
        deferred: false,
        unreadable: { rule: false, zone: false }
      }
      rereadOpened()
    },
    [rereadOpened]
  )
}

// The uid to open: the embed route's own, else the one a deep link saved
function readPendingUid(uid: string | null | undefined): string | null {
  return uid !== undefined ? uid : sessionStorage.getItem(PENDING_EVENT_UID_KEY)
}

type Resolved = { calId: string; events: CalendarEvent[] }

// The event to open in a resolved result, or null when it is not for this page
function pickTarget(
  result: Resolved | null | undefined,
  pendingUid: string,
  calendars: Record<string, Calendar>,
  calId: string | undefined
): { calId: string; uid: string } | null {
  if (!result || !calendars[result.calId]) return null
  if (calId && result.calId !== calId) return null
  const target =
    result.events.find(event => event.uid === pendingUid) ?? result.events[0]
  return target ? { calId: result.calId, uid: target.uid } : null
}

/**
 * When the user reaches the calendar page after following a /events/:uid deep
 * link, resolves the event from its UID and opens the preview modal on top of
 * the default calendar view. On the embed route, opens each event its URL
 * shows.
 */
export function useOpenEventFromUrl({
  userId,
  calendars,
  dispatch,
  setEventDisplayedId,
  setEventDisplayedCalId,
  setEventDisplayedTemp,
  setOpenEventDisplay,
  uid,
  calId,
  displayedEventUid
}: UseOpenEventFromUrlProps): void {
  const processedRef = useRef<string | null>(null)
  const track = useRereadOpenedEvent(calendars, displayedEventUid, dispatch)

  useEffect(() => {
    if (!userId) return
    const pendingUid = readPendingUid(uid)
    if (!pendingUid) {
      // The same event may be opened again once its preview is closed
      processedRef.current = null
      return
    }
    // Wait for the user's calendars to be loaded so the event can be attached
    // to an existing calendar in the store.
    if (processedRef.current === pendingUid || !Object.keys(calendars).length) {
      return
    }

    processedRef.current = pendingUid
    if (uid === undefined) sessionStorage.removeItem(PENDING_EVENT_UID_KEY)

    void (async (): Promise<void> => {
      try {
        const result = await dispatch(
          getEventByUid({ userId, uid: pendingUid, calId })
        ).unwrap()
        const target = pickTarget(result, pendingUid, calendars, calId)
        if (!target) return
        setEventDisplayedId(target.uid)
        setEventDisplayedCalId(target.calId)
        setEventDisplayedTemp(false)
        setOpenEventDisplay(true)
        track(target.calId, target.uid)
      } catch {
        // An unresolved deep link should not break the page: the thunk already
        // reports the failure (e.g. a translated "event not found") to the user.
      }
    })()
  }, [
    userId,
    calendars,
    dispatch,
    setEventDisplayedId,
    setEventDisplayedCalId,
    setEventDisplayedTemp,
    setOpenEventDisplay,
    uid,
    calId,
    track
  ])
}
