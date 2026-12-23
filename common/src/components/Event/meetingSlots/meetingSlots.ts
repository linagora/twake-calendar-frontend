import { normalizeIdentity } from '@common/utils/normalizeIdentity'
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
const MAX_NAME_LENGTH = 100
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

// A calendar whose busy is no list, or a range we cannot read, makes the
// person unknown, not freer than they are
function toRanges(calendars: unknown[]): BusyRange[] | null {
  const raw: unknown[] = []
  for (const calendar of calendars) {
    if (!isRecord(calendar) || !Array.isArray(calendar.busy)) return null
    raw.push(...(calendar.busy as unknown[]))
  }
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
 * The two weeks from the Monday of the later of the start of the event and
 * today (the next Monday from a Saturday or a Sunday), in the zone of the
 * event: the horizon of the request, the period of each week, and the same
 * window to read, as instants. `today` is given, so that this stays pure.
 */
export function meetingWindow(
  start: string,
  timeZone: string,
  today: Date
): {
  horizon: Period
  weeks: [Period, Period]
  from: string
  to: string
} {
  const later = moment.max(
    moment.tz(start, timeZone),
    moment.tz(today, timeZone)
  )
  const weekday = later.clone().add(later.isoWeekday() > 5 ? 1 : 0, 'week')
  const monday = weekday.startOf('isoWeek')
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

/** Whether two addresses are the same one, as the calendar server sees it */
export const sameAddress = (a?: string, b?: string): boolean =>
  normalizeIdentity(a) === normalizeIdentity(b)

/**
 * The people as the harness gets them: no address, so a name that holds an «
 * @ » (or none) becomes a neutral one, distinct for each person, and no name
 * is longer than the contract allows. The screen keeps the real names.
 */
export function sendable(people: Person[]): Person[] {
  return people.map((person, i) => ({
    ...person,
    name:
      person.name.trim() === '' || person.name.includes('@')
        ? `Guest ${i + 1}`
        : person.name.slice(0, MAX_NAME_LENGTH)
  }))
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
