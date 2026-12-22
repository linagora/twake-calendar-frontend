import { EventTokenRight } from '@common/features/Events/eventTokenApi'
import { parseFetchedEvent } from '@common/features/Events/transformers/parseFetchedEvent'
import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { CalendarEvent } from '@common/types/EventsTypes'
import { encodeDavSegment } from '@linagora/twake-utils'
import { useEffect, useRef, useState } from 'react'
import {
  addAttendeeToSharedEvent,
  fetchEventTokenRight,
  fetchSharedEvent,
  SharedEventParticipationStatus
} from '../SharedEventDao'

type SharedEventState =
  | { status: 'loading' }
  | { status: 'missingToken' }
  | { status: 'failed'; error: unknown }
  | {
      status: 'ready'
      event: CalendarEvent
      tokenRight: EventTokenRight
      refreshFailed: boolean
    }

function parseSharedEvent(eventJSON: VCalComponent): CalendarEvent {
  const initialEvent: CalendarEvent = {
    URL: '',
    calId: '',
    uid: '',
    start: '',
    timezone: 'UTC',
    attendee: []
  }

  const parsed = parseFetchedEvent(initialEvent, eventJSON, true)
  if (parsed.uid) {
    parsed.URL = `/calendars/${parsed.calId}/${encodeDavSegment(parsed.uid)}.ics`
  }
  return parsed
}

async function loadSharedEvent(eventToken: string): Promise<SharedEventState> {
  try {
    const [eventRes, tokenRes] = await Promise.all([
      fetchSharedEvent(eventToken),
      fetchEventTokenRight(eventToken)
    ])
    return {
      status: 'ready',
      event: parseSharedEvent(eventRes.eventJSON),
      tokenRight: tokenRes.right,
      refreshFailed: false
    }
  } catch (error) {
    return { status: 'failed', error }
  }
}

interface SharedEventDetailResult {
  state: SharedEventState
  register: (
    mailAddress: string,
    participationStatus: SharedEventParticipationStatus
  ) => Promise<void>
}

export function useFetchSharedEvent(
  eventToken: string
): SharedEventDetailResult {
  const [state, setState] = useState<SharedEventState>({
    status: eventToken ? 'loading' : 'missingToken'
  })
  const activeLoad = useRef<object | null>(null)

  useEffect(() => {
    if (!eventToken) return

    const load = {}
    activeLoad.current = load
    const completeLoad = async (): Promise<void> => {
      const result = await loadSharedEvent(eventToken)
      if (activeLoad.current === load) setState(result)
    }
    void completeLoad()
    return (): void => {
      activeLoad.current = null
    }
  }, [eventToken])

  const register = async (
    mailAddress: string,
    participationStatus: SharedEventParticipationStatus
  ): Promise<void> => {
    const load = activeLoad.current
    await addAttendeeToSharedEvent(eventToken, mailAddress, participationStatus)
    if (activeLoad.current !== load) return

    try {
      const { eventJSON } = await fetchSharedEvent(eventToken)
      const event = parseSharedEvent(eventJSON)
      if (activeLoad.current === load) {
        setState(prev =>
          prev.status === 'ready'
            ? { ...prev, event, refreshFailed: false }
            : prev
        )
      }
    } catch {
      if (activeLoad.current === load) {
        setState(prev =>
          prev.status === 'ready' ? { ...prev, refreshFailed: true } : prev
        )
      }
    }
  }

  return { state, register }
}
