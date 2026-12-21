import moment from 'moment-timezone'

export type BusyRange = { start: string; end: string }
export type DayPart = 'morning' | 'afternoon'
export type Rules = {
  durationMinutes: number
  dayPart: DayPart | null
  excludedDays: string[]
  optional: string[]
}
export type Period = { start: string; end: string }
export type Person = {
  id: string
  name: string
  self: boolean
  /** null: the calendar cannot be read, never to be counted free */
  busy: BusyRange[] | null
}
export type MeetingSlotsRequest = {
  message: string | null
  timeZone: string
  horizon: Period
  period: Period
  people: Person[]
  rules: Rules
}
export type Slot = {
  start: string
  end: string
  missing: string[]
  optionalMissing: string[]
  unknown: string[]
  chained: string[]
}
export type MeetingSlotsAnswer = {
  understood: boolean
  period: Period
  rules: Rules
  exact: boolean
  slots: Slot[]
}

/** The limits of the contract of POST /v1/meeting-slots */
export const MAX_PEOPLE = 20
export const MESSAGE_MAX_LENGTH = 500
const MIN_DURATION = 15
const MAX_DURATION = 480
const DEFAULT_DURATION = 60

const COMPACT_UTC = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function toInstant(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const ms = Date.parse(value.replace(COMPACT_UTC, '$1-$2-$3T$4:$5:$6Z'))
  return Number.isNaN(ms) ? null : new Date(ms).toISOString()
}

// Only start and end leave: the uid or the title the server may add stay here
function toRange(raw: unknown): BusyRange | null {
  if (!isRecord(raw)) return null
  const start = toInstant(raw.start)
  const end = toInstant(raw.end)
  return start && end ? { start, end } : null
}

// A range we cannot read makes the calendar unknown, not freer than it is
function toRanges(calendars: unknown[]): BusyRange[] | null {
  const raw = calendars.flatMap((c): unknown[] =>
    isRecord(c) && Array.isArray(c.busy) ? (c.busy as unknown[]) : []
  )
  const ranges = raw.map(toRange)
  return ranges.every(r => r !== null) ? ranges : null
}

/**
 * The busy ranges by user id of the answer of POST dav/calendars/freebusy. A
 * user missing from the answer, or with no calendar to read, has no entry.
 */
export function parseFreeBusy(payload: unknown): Record<string, BusyRange[]> {
  const users =
    isRecord(payload) && Array.isArray(payload.users) ? payload.users : []
  return Object.fromEntries(
    users.flatMap(user => {
      if (!isRecord(user) || typeof user.id !== 'string') return []
      if (!Array.isArray(user.calendars) || user.calendars.length === 0)
        return []
      const ranges = toRanges(user.calendars)
      return ranges ? [[user.id, ranges]] : []
    })
  )
}

/**
 * The two weeks from the Monday of the week of `start`, in the zone of the
 * event: the horizon of the request, the period of each week, and the same
 * window to read, as instants.
 */
export function meetingWindow(
  start: string,
  timeZone: string
): {
  horizon: Period
  weeks: [Period, Period]
  from: string
  to: string
} {
  const monday = moment.tz(start, timeZone).startOf('isoWeek')
  const day = (offset: number): string =>
    monday.clone().add(offset, 'days').format('YYYY-MM-DD')
  const utc = (offset: number): string =>
    monday.clone().add(offset, 'days').toISOString()
  return {
    horizon: { start: day(0), end: day(13) },
    weeks: [
      { start: day(0), end: day(6) },
      { start: day(7), end: day(13) }
    ],
    from: utc(0),
    to: utc(14)
  }
}

/** The first name, or the whole name for two people sharing a first name */
export function shortNames(names: string[]): string[] {
  const firsts = names.map(name => name.trim().split(/\s+/)[0])
  const seen = new Map<string, number>()
  for (const first of firsts) {
    const key = first.toLowerCase()
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  return names.map((name, i) =>
    (seen.get(firsts[i].toLowerCase()) ?? 0) > 1 ? name.trim() : firsts[i]
  )
}

/** The duration of the form, when the contract allows it */
export function defaultDuration(
  start: string,
  end: string,
  allday: boolean,
  timeZone: string
): number {
  if (allday) return DEFAULT_DURATION
  const minutes = moment
    .tz(end, timeZone)
    .diff(moment.tz(start, timeZone), 'minutes')
  return minutes >= MIN_DURATION && minutes <= MAX_DURATION
    ? minutes
    : DEFAULT_DURATION
}

export function durationChoices(current: number): number[] {
  return [...new Set([30, 60, 90, current])].sort((a, b) => a - b)
}

/** The next shorter duration to offer, or null at the shortest */
export function shorterDuration(minutes: number): number | null {
  return minutes > 30 ? Math.max(MIN_DURATION, minutes - 30) : null
}

/** The week of the window the period starts in: 0, or 1 from the second Monday */
export function weekIndexOf(period: Period, weeks: [Period, Period]): 0 | 1 {
  return period.start >= weeks[1].start ? 1 : 0
}

export function isWholeWeek(period: Period, weeks: [Period, Period]): boolean {
  const week = weeks[weekIndexOf(period, weeks)]
  return period.start === week.start && period.end === week.end
}

export function buildRequest(
  input: Omit<MeetingSlotsRequest, 'horizon'> & {
    window: ReturnType<typeof meetingWindow>
  }
): MeetingSlotsRequest {
  const { window, ...rest } = input
  return { ...rest, horizon: window.horizon }
}
