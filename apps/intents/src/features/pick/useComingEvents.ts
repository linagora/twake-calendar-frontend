import type { RootState } from '@common/app/store'
import type { Calendar } from '@common/types/CalendarTypes'
import type { CalendarEvent } from '@common/types/EventsTypes'
import { extractCalendarOwnerId } from '@common/utils/extractEventBaseUuid'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import { useEffect, useState } from 'react'
import { useStore } from 'react-redux'
import { comingEvents, fetchComingEvents, uidOf } from '../pickEventIntent'

/** The list while it loads, once loaded (with the moment it was read), or failed */
export type Coming = { status: 'loading' } | { status: 'failed' } | Loaded

interface Loaded {
  status: 'loaded'
  events: CalendarEvent[]
  /** The moment of the last filtering */
  loadedAt: number
  /** As read, to be filtered again with a later clock */
  all: CalendarEvent[]
  timeZone: string
}

// The list as of now: the moment goes with it, for "today" and "now"
function loaded(all: CalendarEvent[], timeZone: string): Loaded {
  const loadedAt = Date.now()
  return {
    status: 'loaded',
    events: comingEvents(all, loadedAt, timeZone),
    loadedAt,
    all,
    timeZone
  }
}

// The calendars the user owns, and the time zone they read them in
function ownCalendars({ calendars, user, settings }: RootState): {
  own: Calendar[]
  timeZone: string
} {
  const userId = user.userData?.openpaasId ?? ''
  return {
    own: Object.values(calendars.list).filter(
      cal => extractCalendarOwnerId(cal.id) === userId
    ),
    timeZone: settings.timeZone ?? browserDefaultTimeZone
  }
}

/**
 * Loads, once, the events still to come of the calendars the user owns
 * (pickEventIntent.ts). In an Effect, as it talks to the calendar server;
 * the cleanup aborts the request, so that StrictMode's second run is the
 * one that counts. The store is read, never watched: a change of it must
 * not reload the list under the user's hands. `isStillOffered` filters the
 * list again with the clock of now (an event may have ended while the page
 * was open), draws it, and says whether the UID is still in it. Used by PickEventIntentPage.
 */
export function useComingEvents(): {
  coming: Coming
  /** Filters again with the clock of now: whether the UID is still offered */
  isStillOffered: (uid: string) => boolean
} {
  const store = useStore<RootState>()
  const [coming, setComing] = useState<Coming>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    const { own, timeZone } = ownCalendars(store.getState())
    fetchComingEvents(own, controller.signal, timeZone)
      .then(events => setComing(loaded(events, timeZone)))
      .catch(() => {
        if (!controller.signal.aborted) setComing({ status: 'failed' })
      })
    return (): void => controller.abort()
  }, [store])
  const isStillOffered = (uid: string): boolean => {
    if (coming.status !== 'loaded') return false
    const next = loaded(coming.all, coming.timeZone)
    setComing(next)
    return next.events.some(event => uidOf(event) === uid)
  }
  return { coming, isStillOffered }
}
