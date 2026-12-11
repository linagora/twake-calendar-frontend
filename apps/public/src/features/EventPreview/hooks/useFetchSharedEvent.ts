import { EventTokenRight } from '@common/features/Events/eventTokenApi'
import { parseFetchedEvent } from '@common/features/Events/transformers/parseFetchedEvent'
import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { userAttendee } from '@common/features/User/models/attendee'
import { CalendarEvent } from '@common/types/EventsTypes'
import { normalizeIdentity } from '@common/utils/normalizeIdentity'
import { encodeDavSegment } from '@linagora/twake-utils'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { fetchEventTokenRight, fetchSharedEvent } from '../SharedEventDao'
import { getSanitizedHttpErrorMessage } from './useEventDetailError'

export interface SharedEventDetailResult {
  event: CalendarEvent | undefined
  tokenRight: EventTokenRight | undefined
  loading: boolean
  error: boolean
  errorDetail: string | undefined
  refetch: () => Promise<boolean>
  appendAttendeeLocally: (mailAddress: string) => void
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

export const useFetchSharedEvent = (
  eventToken: string | null
): SharedEventDetailResult => {
  const { t } = useI18n()
  const trimmedToken = eventToken?.trim() || null
  const [event, setEvent] = useState<CalendarEvent | undefined>(undefined)
  const [tokenRight, setTokenRight] = useState<EventTokenRight | undefined>(
    undefined
  )
  const [loading, setLoading] = useState<boolean>(Boolean(trimmedToken))
  const [error, setError] = useState<boolean>(!trimmedToken)
  const [errorDetail, setErrorDetail] = useState<string | undefined>(
    !trimmedToken ? t('error.missingToken') : undefined
  )
  const isMountedRef = useRef(true)

  useEffect(() => {
    isMountedRef.current = true
    return (): void => {
      isMountedRef.current = false
    }
  }, [])

  useEffect((): (() => void) | void => {
    if (!trimmedToken) {
      setEvent(undefined)
      setTokenRight(undefined)
      setLoading(false)
      setError(true)
      setErrorDetail(t('error.missingToken'))
      return
    }

    let active = true
    setLoading(true)
    setError(false)
    setErrorDetail(undefined)

    const loadData = async (): Promise<void> => {
      try {
        const [eventRes, tokenRes] = await Promise.all([
          fetchSharedEvent(trimmedToken),
          fetchEventTokenRight(trimmedToken)
        ])
        if (!active) return
        setEvent(parseSharedEvent(eventRes.eventJSON))
        setTokenRight(tokenRes.right)
        setLoading(false)
      } catch (err) {
        console.error('Failed to fetch shared event:', err)
        if (!active) return
        setError(true)
        setErrorDetail(getSanitizedHttpErrorMessage(err, t))
        setLoading(false)
      }
    }

    void loadData()

    return (): void => {
      active = false
    }
  }, [trimmedToken, t])

  const refetch = useCallback(async (): Promise<boolean> => {
    if (!trimmedToken) return false
    try {
      const eventRes = await fetchSharedEvent(trimmedToken)
      if (!isMountedRef.current) return false
      setEvent(parseSharedEvent(eventRes.eventJSON))
      return true
    } catch (err) {
      console.error('Failed to refresh shared event:', err)
      return false
    }
  }, [trimmedToken])

  const appendAttendeeLocally = useCallback((mailAddress: string): void => {
    const normalized = normalizeIdentity(mailAddress)
    setEvent(prev => {
      if (!prev) return prev
      const alreadyExists = (prev.attendee ?? []).some(
        attendee => normalizeIdentity(attendee.cal_address) === normalized
      )
      if (alreadyExists) return prev
      return {
        ...prev,
        attendee: [
          ...(prev.attendee ?? []),
          new userAttendee({
            cal_address: mailAddress,
            partstat: 'NEEDS-ACTION'
          })
        ]
      }
    })
  }, [])

  return {
    event,
    tokenRight,
    loading,
    error,
    errorDetail,
    refetch,
    appendAttendeeLocally
  }
}
