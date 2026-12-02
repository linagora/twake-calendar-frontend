import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import {
  getEventByUid,
  setCalendarError
} from '@common/features/Calendars/CalendarSlice'
import { extractCalendarEvents } from '@common/features/Calendars/utils/extractCalendarEvents'
import { canWriteToCalendar } from '@common/features/Calendars/utils/calendarPermissions'
import { fetchEventJCal } from '@common/features/Events/EventDao'
import type { userData } from '@common/features/User/userDataTypes'
import { handleRSVPClick } from '@common/features/Events/AttendanceValidation/handleRSVPClick'
import { createEventContext } from '@common/features/Events/createEventContext'
import type { Calendar } from '@common/types/CalendarTypes'
import type { CalendarEvent } from '@common/types/EventsTypes'
import type { UnknownAction } from '@reduxjs/toolkit'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  cardCandidates,
  isExpectedEvent,
  isMaster,
  isStillInvited,
  replyToSend,
  type ExpectedEvent,
  type Reply
} from './openEventIntent'

/** What handleRSVPClick hands to its state setter for an occurrence */
export type ReplyToOccurrence = (updater: unknown) => Promise<void>

/** The longest a close waits for a reply in flight */
const CLOSE_WAIT_MS = 10_000

const noop = (): void => {}

/**
 * handleRSVPClick asks « this occurrence or all of them? » of an occurrence
 * (an event whose UID holds its RECURRENCE-ID: the lookup picks one only
 * when the master does not invite the user) by handing what to do once
 * answered to a state setter, as an updater. The frame asks no question:
 * the reply goes to that occurrence alone (its RECURRENCE-ID, with the
 * address of the user, as the lookup checked it), then the event is loaded
 * again. The master of a series, which the lookup gives as its first
 * occurrence (isMaster), is replied to for the whole series.
 *
 * @returns the setter, whose promise ends once the event is loaded again
 *   (loaded or not: the reply confirmed is already in the store)
 */
export function useReplyToOccurrence(
  uid: string,
  event: CalendarEvent | undefined
): ReplyToOccurrence {
  const dispatch = useAppDispatch()
  const userId = useAppSelector(state => state.user.userData?.openpaasId) ?? ''
  const reloadsRef = useRef(0)
  const choice = event && isMaster(event) ? 'all' : 'solo'
  return useCallback(
    async (updater: unknown): Promise<void> => {
      const afterChoice = (
        updater as () => (type: 'solo' | 'all') => Promise<void>
      )()
      await afterChoice(choice)
      const order = ++reloadsRef.current
      const reload = getEventByUid({ userId, uid })
      // Two clicks reload the event at once, and each answer replaces the
      // event in the store (getEventByUid, shared with the rest of Calendar).
      // A newer reload starts once the newer reply was answered, which the
      // store holds: an older answer ending after it started is dropped
      // before the reducer sees it, whether the newer one succeeds or fails.
      // Local to OPEN, the thunk is left as the rest of Calendar uses it.
      await dispatch((storeDispatch, getState, extra) =>
        reload(
          ((action: UnknownAction): UnknownAction =>
            order < reloadsRef.current
              ? action
              : storeDispatch(action)) as typeof storeDispatch,
          getState,
          extra
        )
      )
    },
    [dispatch, userId, uid, choice]
  )
}

// The reply asked, to send at once: none outside a calendar the user may
// write to (a delegation read only), nor when the user is not invited or
// already gave it
function askedReplyToSend(
  event: CalendarEvent | undefined,
  calendar: Calendar | undefined,
  user: userData,
  asked: Reply | null
): Reply | null {
  if (!event || !calendar) return null
  if (!canWriteToCalendar(calendar, user.openpaasId ?? '')) return null
  return replyToSend(event, user.email, asked)
}

// The event as the server holds it now, read again right before the write,
// is still the one the card shows and still invites the user: its organizer
// may have renamed, moved or cancelled it, or taken the user out, since the
// lookup. Read as the lookup reads it (extractCalendarEvents), and on the
// same VEVENTs (cardCandidates, isStillInvited).
async function isStillExpected(
  event: CalendarEvent,
  calendar: Calendar,
  expected: ExpectedEvent | null,
  email: string
): Promise<boolean> {
  const jCal = await fetchEventJCal(event)
  const events = extractCalendarEvents(
    {
      data: jCal,
      _links: { self: { href: event.URL } }
    },
    { cal: calendar, color: calendar.color }
  )
  return (
    isExpectedEvent(cardCandidates(events, event, email), expected) &&
    isStillInvited(events, event, email)
  )
}

/** The reply asked with OPEN, and what the card showed of its event */
export interface AskedReply {
  event: CalendarEvent | undefined
  calendar: Calendar | undefined
  /** null when none may go at once (the event is not the one of the card) */
  reply: Reply | null
  expected: ExpectedEvent | null
}

/**
 * Sends the reply the client asked for, once the event is found, through
 * the path of the reply buttons (handleRSVPClick), before the preview shows:
 * nothing can close the frame while it is in flight. The event is read
 * again first: changed since the lookup, cancelled, or no longer inviting
 * the user, nothing is written. A refused
 * reply shows the calendar's error over the preview. In an Effect, as it
 * talks to the calendar server; the ref keeps it to once. Used by
 * OpenEventIntentPage.
 *
 * @returns whether that reply is still in flight, and whether it was not
 *   sent because the event changed
 */
export function useAskedReply(
  { event, calendar, reply: asked, expected }: AskedReply,
  replyToOccurrence: ReplyToOccurrence
): { isReplying: boolean; hasChanged: boolean } {
  const dispatch = useAppDispatch()
  const user = useAppSelector(state => state.user.userData)
  const reply = askedReplyToSend(event, calendar, user, asked)
  const [isAnswered, setIsAnswered] = useState(false)
  const [hasChanged, setHasChanged] = useState(false)
  const startedRef = useRef(false)

  useEffect(() => {
    if (!event || !calendar || reply === null || startedRef.current) return
    startedRef.current = true
    // handleRSVPClick hands an occurrence over to the setter and returns:
    // the reply is answered once that follow-up is done too
    let followUp: Promise<void> = Promise.resolve()
    const send = async (): Promise<void> => {
      if (!(await isStillExpected(event, calendar, expected, user.email))) {
        setHasChanged(true)
        return
      }
      await handleRSVPClick(
        reply,
        createEventContext(event, calendar, user),
        user,
        updater => {
          followUp = replyToOccurrence(updater)
        },
        noop,
        dispatch
      )
      await followUp
    }
    void send()
      // The read again failed: as a reply the server refused
      .catch(() =>
        dispatch(
          setCalendarError('TRANSLATION:error.participationUpdateFailed')
        )
      )
      .finally(() => setIsAnswered(true))
  }, [event, calendar, user, reply, expected, dispatch, replyToOccurrence])

  return { isReplying: reply !== null && !isAnswered, hasChanged }
}

/**
 * Whether the close waited long enough: true 10 s after it was asked. The
 * client has no close button of its own here: a server that never answers
 * must not keep the user in the frame. A timer in an Effect, cleared when
 * the page goes.
 */
function useIsLate(isClosing: boolean): boolean {
  const [isLate, setIsLate] = useState(false)
  useEffect(() => {
    if (!isClosing) return
    const timer = setTimeout(() => setIsLate(true), CLOSE_WAIT_MS)
    return (): void => clearTimeout(timer)
  }, [isClosing])
  return isLate
}

/**
 * The close of the preview, held while a reply the user clicked is in
 * flight (sent by the buttons, then, for an occurrence, its reload): the
 * client removes the frame once it has its answer, which would abort that
 * reply and give it the former one. The reloads are counted, each click its
 * own: one ended says nothing of the others. The Effect closes once nothing
 * is in flight (or after 10 s: the former one then), with the reply then in
 * the store: the new one once the server confirmed it, the former one when
 * it refused it. Used by EventPreviewInPage.
 *
 * @returns what the close button calls, what AttendanceValidation tells of
 *   its replies, and the reply to an occurrence, followed
 */
export function useCloseOnceAnswered(
  reply: Reply | null,
  onClose: (reply: Reply | null) => void,
  replyToOccurrence: ReplyToOccurrence
): {
  close: () => void
  setIsSending: (isSending: boolean) => void
  replyToFollowedOccurrence: (updater: unknown) => void
} {
  const [isClosing, setIsClosing] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [reloads, setReloads] = useState(0)
  const isLate = useIsLate(isClosing)
  const isInFlight = isSending || reloads > 0
  useEffect(() => {
    if (isClosing && (isLate || !isInFlight)) onClose(reply)
  }, [isClosing, isLate, isInFlight, reply, onClose])
  return {
    close: () => setIsClosing(true),
    setIsSending,
    replyToFollowedOccurrence: (updater): void => {
      setReloads(count => count + 1)
      void replyToOccurrence(updater).finally(() =>
        setReloads(count => count - 1)
      )
    }
  }
}
