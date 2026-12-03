import type { RootState } from '@common/app/store'
import type { CalendarEvent } from '@common/types/EventsTypes'
import { extractCalendarOwnerId } from '@common/utils/extractEventBaseUuid'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import { useEffect, useState } from 'react'
import { useStore } from 'react-redux'
import { comingEvents, fetchComingEvents } from '../pickEventIntent'

/** The list while it loads, once loaded (with the moment it was read), or failed */
export type Coming =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; events: CalendarEvent[]; loadedAt: number }

// The list as read now: the moment goes with it, for "today" and "now"
function loaded(events: CalendarEvent[], timeZone: string): Coming {
  const loadedAt = Date.now()
  return {
    status: 'loaded',
    events: comingEvents(events, loadedAt, timeZone),
    loadedAt
  }
}

/**
 * Loads, once, the events still to come of the calendars the user owns
 * (pickEventIntent.ts). In an Effect, as it talks to the calendar server;
 * the cleanup aborts the request, so that StrictMode's second run is the
 * one that counts. The store is read, never watched: a change of it must
 * not reload the list under the user's hands. Used by PickEventIntentPage.
 */
export function useComingEvents(): Coming {
  const store = useStore<RootState>()
  const [coming, setComing] = useState<Coming>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    const { calendars, user, settings } = store.getState()
    const timeZone = settings.timeZone ?? browserDefaultTimeZone
    const userId = user.userData?.openpaasId ?? ''
    const own = Object.values(calendars.list).filter(
      cal => extractCalendarOwnerId(cal.id) === userId
    )
    fetchComingEvents(own, controller.signal, timeZone)
      .then(events => setComing(loaded(events, timeZone)))
      .catch(() => {
        if (!controller.signal.aborted) setComing({ status: 'failed' })
      })
    return (): void => controller.abort()
  }, [store])
  return coming
}
