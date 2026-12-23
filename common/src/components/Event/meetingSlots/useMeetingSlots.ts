import { resolveAll } from '@common/components/Attendees/useFreeBusy'
import { getBusyRanges } from '@common/features/Events/FreeBusyApi'
import type { userAttendee } from '@common/features/User/models/attendee'
import type { RefObject } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  defaultDuration,
  meetingWindow,
  sameAddress,
  sendable,
  type MeetingSlotsAnswer,
  type Period,
  type Person,
  weekIndexOf,
  type Rules
} from './meetingSlots'
import { MeetingSlotsError, requestMeetingSlots } from './meetingSlotsApi'

export interface MeetingSlotsInput {
  attendees: userAttendee[]
  /** Who the event is organised by: the owner of the calendar chosen */
  organizer: { name: string; email: string }
  /** The signed-in user: only searched when they are a participant */
  me: { id: string; email: string }
  start: string
  end: string
  allday: boolean
  timezone: string
  /** Left out of the busy ranges: the event itself, when all of it moves */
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

type Span = ReturnType<typeof meetingWindow>

const failed = (): never => {
  throw new MeetingSlotsError('failed')
}

// The organizer is resolved too, unless it is the signed-in user
async function resolveUserIds(
  input: MeetingSlotsInput,
  others: userAttendee[],
  organizerIsMe: boolean
): Promise<Map<string, string | undefined>> {
  const resolved = await resolveAll([
    ...(organizerIsMe ? [] : [{ email: input.organizer.email }]),
    ...others.map(a => ({ email: a.cal_address, userId: a.openpaasId }))
  ])
  return new Map(resolved.map(r => [r.email, r.userId]))
}

const asPerson = (
  a: userAttendee,
  index: number,
  busy: Awaited<ReturnType<typeof getBusyRanges>>,
  userIds: Map<string, string | undefined>
): Person => ({
  id: opaqueId(index + 1),
  name: a.cn || a.cal_address,
  self: false,
  busy: busy[userIds.get(a.cal_address) ?? ''] ?? null
})

async function loadPeople(
  input: MeetingSlotsInput,
  span: Span
): Promise<Person[]> {
  const { organizer, me } = input
  const organizerIsMe = sameAddress(organizer.email, me.email)
  const others = input.attendees.filter(
    a => !sameAddress(a.cal_address, organizer.email)
  )
  const userIds = await resolveUserIds(input, others, organizerIsMe)
  const organizerId = organizerIsMe ? me.id : userIds.get(organizer.email)
  // Without its own calendar the search could not keep the organizer free
  if (!organizerId) return failed()
  const busy = await getBusyRanges(
    [
      ...new Set([organizerId, ...others.map(a => userIds.get(a.cal_address))])
    ].filter((id): id is string => Boolean(id)),
    span.from,
    span.to,
    input.eventUid,
    input.timezone
  ).catch(failed)
  const own = busy[organizerId] ?? failed()
  return [
    {
      id: opaqueId(0),
      name: organizer.name || organizer.email,
      self: true,
      busy: own
    },
    ...others.map((a, i) => asPerson(a, i, busy, userIds))
  ]
}

type Searched = { answer: MeetingSlotsAnswer; people: Person[] }

// The people are read once; a failed read is tried again with the next search
async function runSearch(
  input: MeetingSlotsInput,
  span: Span,
  next: Query,
  peopleLoad: RefObject<Promise<Person[]> | null>,
  signal: AbortSignal
): Promise<Searched> {
  peopleLoad.current ??= loadPeople(input, span).catch(error => {
    peopleLoad.current = null
    throw error
  })
  const people = await peopleLoad.current
  const answer = await requestMeetingSlots(
    {
      message: next.message,
      timeZone: input.timezone,
      horizon: span.horizon,
      period: next.period,
      rules: next.rules,
      people: sendable(people)
    },
    signal
  )
  return { answer, people }
}

// What the search keeps of the answer. Only a sentence can change the period:
// the harness reads it there.
const adopted = (next: Query, { answer }: Searched): Query => ({
  period: next.message ? answer.period : next.period,
  message: null,
  rules: answer.rules
})

// The sentence leaves the field once it is understood, unless it was edited
const clearedBy =
  (message: string | null, understood: boolean) =>
  (typed: string): string =>
    understood && message && typed.trim() === message ? '' : typed

const isRateLimited = (error: unknown): boolean =>
  error instanceof MeetingSlotsError && error.kind === 'rateLimited'

/**
 * The search of a meeting slot of the finder: reads the busy ranges once,
 * then asks the harness again for each change of duration, week or rules. A
 * newer search aborts the older one, so an old answer never replaces a new
 * one, and leaving the view aborts the one in flight.
 *
 * It also owns the sentence of the user: `sentence` is what the field shows,
 * `query.message` the sentence sent and not read yet. A search replaced or
 * failed sends it again with the next request; once read it is sent no more,
 * and it leaves the field only when understood.
 * Used by FindMeetingSlot.
 */
export function useMeetingSlots(options: MeetingSlotsInput): {
  status: Status
  answer: MeetingSlotsAnswer | null
  people: Person[] | null
  rules: Rules
  period: Period
  weekIndex: 0 | 1
  weeks: ReturnType<typeof meetingWindow>['weeks']
  sentence: string
  setSentence: (sentence: string) => void
  setDuration: (minutes: number) => void
  setWeek: (index: 0 | 1) => void
  ask: () => void
  change: (patch: { rules?: Rules; period?: Period }) => void
  retry: () => void
} {
  // The form is hidden while the finder is open: what it saw is what it uses
  const [input] = useState(options)
  const [span] = useState(() =>
    meetingWindow(input.start, input.timezone, new Date())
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
  const [sentence, setSentence] = useState('')
  const [result, setResult] = useState<Result>({
    status: 'loading',
    answer: null,
    people: null
  })
  const current = useRef<AbortController | null>(null)
  const peopleLoad = useRef<Promise<Person[]> | null>(null)

  const launch = useCallback(
    (next: Query): void => {
      current.current?.abort()
      const mine = new AbortController()
      current.current = mine
      runSearch(input, span, next, peopleLoad, mine.signal)
        .then(done => {
          if (mine.signal.aborted) return done
          setQuery(adopted(next, done))
          setSentence(clearedBy(next.message, done.answer.understood))
          setResult({ status: 'ready', ...done })
          return done
        })
        .catch((error: unknown) => {
          if (mine.signal.aborted) return
          setResult(prev => ({
            ...prev,
            status: isRateLimited(error) ? 'rateLimited' : 'failed'
          }))
        })
    },
    [input, span]
  )

  useEffect(() => {
    launch(initial)
    return (): void => current.current?.abort()
  }, [launch, initial])

  const go = (asked: Query): void => {
    // An unread sentence goes again only while it is still in the field,
    // unchanged: erased, it must not block the later searches
    const sent = asked.message === sentence.trim() ? asked.message : null
    const next = { ...asked, message: sent }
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
    sentence,
    setSentence,
    setDuration: durationMinutes =>
      go({ ...query, rules: { ...query.rules, durationMinutes } }),
    setWeek: index => go({ ...query, period: span.weeks[index] }),
    ask: (): void => {
      const message = sentence.trim()
      if (message) go({ ...query, message })
    },
    change: patch => go({ ...query, ...patch }),
    retry: () => go(query)
  }
}
