import { resolveAll } from '@common/components/Attendees/useFreeBusy'
import { getBusyRanges } from '@common/features/Events/FreeBusyApi'
import type { userAttendee } from '@common/features/User/models/attendee'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  buildRequest,
  defaultDuration,
  meetingWindow,
  type MeetingSlotsAnswer,
  type Period,
  type Person,
  weekIndexOf,
  type Rules
} from './meetingSlots'
import { MeetingSlotsError, requestMeetingSlots } from './meetingSlotsApi'

export interface MeetingSlotsInput {
  attendees: userAttendee[]
  self: { id: string; name: string; email: string }
  start: string
  end: string
  allday: boolean
  timezone: string
  eventUid?: string | null
}

type Query = { period: Period; rules: Rules; message: string | null }
type Status = 'loading' | 'ready' | 'failed' | 'rateLimited'
type Result = {
  status: Status
  answer: MeetingSlotsAnswer | null
  people: Person[] | null
}

// The identifiers the harness gets: never the e-mail, nor the id of the user
const opaqueId = (index: number): string => `p${index}`

async function loadPeople(
  input: MeetingSlotsInput,
  span: ReturnType<typeof meetingWindow>
): Promise<Person[]> {
  const others = input.attendees.filter(
    a => a.cal_address.toLowerCase() !== input.self.email.toLowerCase()
  )
  const resolved = await resolveAll(
    others.map(a => ({ email: a.cal_address, userId: a.openpaasId }))
  )
  const userIds = new Map(resolved.map(r => [r.email, r.userId]))
  const busy = await getBusyRanges(
    [input.self.id, ...userIds.values()],
    span.from,
    span.to,
    input.eventUid,
    input.timezone
  ).catch(() => {
    throw new MeetingSlotsError('failed')
  })
  // Without its own calendar the search could not keep the organizer free
  const own = busy[input.self.id]
  if (!own) throw new MeetingSlotsError('failed')
  return [
    { id: opaqueId(0), name: input.self.name, self: true, busy: own },
    ...others.map((a, i) => ({
      id: opaqueId(i + 1),
      name: (a.cn || a.cal_address).slice(0, 100),
      self: false,
      busy: busy[userIds.get(a.cal_address) ?? ''] ?? null
    }))
  ]
}

/**
 * The search of a meeting slot of the finder: reads the busy ranges once,
 * then asks the harness again for each change of duration, week or rules. A
 * newer search aborts the older one, so an old answer never replaces a new
 * one. Used by FindMeetingSlot.
 */
export function useMeetingSlots(options: MeetingSlotsInput): {
  status: Status
  answer: MeetingSlotsAnswer | null
  people: Person[] | null
  rules: Rules
  period: Period
  weekIndex: 0 | 1
  weeks: ReturnType<typeof meetingWindow>['weeks']
  setDuration: (minutes: number) => void
  setWeek: (index: 0 | 1) => void
  ask: (message: string) => void
  change: (patch: { rules?: Rules; period?: Period }) => void
  retry: () => void
} {
  // The form is hidden while the finder is open: what it saw is what it uses
  const [input] = useState(options)
  const span = useMemo(
    () => meetingWindow(input.start, input.timezone),
    [input]
  )
  const [initial] = useState<Query>(() => ({
    period: span.weeks[0],
    message: null,
    rules: {
      durationMinutes: defaultDuration(
        input.start,
        input.end,
        input.allday,
        input.timezone
      ),
      dayPart: null,
      excludedDays: [],
      optional: []
    }
  }))
  const [query, setQuery] = useState(initial)
  const [result, setResult] = useState<Result>({
    status: 'loading',
    answer: null,
    people: null
  })
  const current = useRef<AbortController | null>(null)
  const peopleLoad = useRef<Promise<Person[]> | null>(null)

  const launch = useCallback(
    (next: Query): (() => void) => {
      current.current?.abort()
      const mine = new AbortController()
      current.current = mine
      const search = async (): Promise<{
        answer: MeetingSlotsAnswer
        people: Person[]
      }> => {
        peopleLoad.current ??= loadPeople(input, span).catch(error => {
          peopleLoad.current = null
          throw error
        })
        const people = await peopleLoad.current
        const answer = await requestMeetingSlots(
          buildRequest({
            message: next.message,
            timeZone: input.timezone,
            window: span,
            period: next.period,
            rules: next.rules,
            people
          }),
          mine.signal
        )
        return { answer, people }
      }
      search()
        .then(done => {
          if (mine.signal.aborted) return done
          setQuery({
            // Only a sentence can change the period: the harness reads it there
            period: next.message ? done.answer.period : next.period,
            message: null,
            rules: done.answer.rules
          })
          setResult({ status: 'ready', ...done })
          return done
        })
        .catch((error: unknown) => {
          if (mine.signal.aborted) return
          const rateLimited =
            error instanceof MeetingSlotsError && error.kind === 'rateLimited'
          setResult(prev => ({
            ...prev,
            status: rateLimited ? 'rateLimited' : 'failed'
          }))
        })
      return () => mine.abort()
    },
    [input, span]
  )

  useEffect(() => launch(initial), [launch, initial])

  const go = (next: Query): void => {
    setQuery(next)
    setResult(prev => ({ ...prev, status: 'loading' }))
    launch(next)
  }

  return {
    ...result,
    rules: query.rules,
    period: query.period,
    weekIndex: weekIndexOf(query.period, span.weeks),
    weeks: span.weeks,
    setDuration: durationMinutes =>
      go({
        ...query,
        message: null,
        rules: { ...query.rules, durationMinutes }
      }),
    setWeek: index =>
      go({ ...query, message: null, period: span.weeks[index] }),
    ask: message => go({ ...query, message }),
    change: patch => go({ ...query, ...patch, message: null }),
    retry: () => go(query)
  }
}
