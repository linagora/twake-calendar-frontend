import ICAL from 'ical.js'

/**
 * The last year a stored VTIMEZONE is expanded to: an instant after it reads
 * with the offsets of that year. ical.js expands the observances of a zone
 * from their DTSTART up to the year asked for, synchronously, so the year of
 * an event (up to 9999) must not set the cost of reading it.
 */
export const MAX_COVERAGE_YEAR = 2200

/**
 * The number of changes of offset the stored VTIMEZONEs of one calendar
 * object may expand to. A zone of Outlook (two yearly observances from 1601)
 * costs about 1,200 up to MAX_COVERAGE_YEAR; ical.js expands about 50,000
 * changes a second.
 */
export const MAX_EXPANSION_COST = 20_000

const LAST_EXPANDED_YEAR = MAX_COVERAGE_YEAR + ICAL.Timezone.EXTRA_COVERAGE

type RecurParts = ICAL.Recur['parts']

const DAYS_PER_YEAR = 366

// The parts a rule of a real zone uses: the day of the change of offset in a
// month, as an ordinal weekday ("-1SU"), a day of the month, or both ("SU"
// and 8 to 14)
const ZONE_PARTS = new Set<string>(['BYMONTH', 'BYMONTHDAY', 'BYDAY'])

// 28 consecutive years of the Gregorian calendar between 1901 and 2099 start
// on every weekday, leap or not: the 14 kinds of year
const KINDS_OF_YEAR = Array.from({ length: 28 }, (_, index) => 2000 + index)

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate()

const weekdayOf = (year: number, month: number, day: number): string =>
  ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][
    new Date(Date.UTC(year, month - 1, day)).getUTCDay()
  ]

const BYDAY_VALUE = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/

const isIntegerIn = (value: unknown, min: number, max: number): boolean =>
  Number.isInteger(value) &&
  (value as number) >= min &&
  (value as number) <= max

const isMonth = (value: unknown): boolean => isIntegerIn(value, 1, 12)

const isMonthDay = (value: unknown): boolean =>
  isIntegerIn(Math.abs(value as number), 1, 31)

// A weekday, alone or with its rank in the month: from the first to the
// fifth, from the start or the end
function isMonthWeekday(value: unknown): boolean {
  const [, ordinal, name] = BYDAY_VALUE.exec(String(value)) ?? []
  return !!name && (!ordinal || isIntegerIn(Math.abs(Number(ordinal)), 1, 5))
}

const SELECTOR_DOMAINS: Record<string, (value: unknown) => boolean> = {
  BYMONTH: isMonth,
  BYMONTHDAY: isMonthDay,
  BYDAY: isMonthWeekday
}

// Whether each selector lists distinct values of its domain: the days of a
// rule are searched for value by value, so a repeated or impossible one only
// multiplies the work, and a real zone writes neither
const hasDistinctSelectorsInDomain = (parts: RecurParts): boolean =>
  Object.entries(SELECTOR_DOMAINS).every(([name, inDomain]) => {
    const values = (parts[name as keyof RecurParts] ?? []) as unknown[]
    return values.every(inDomain) && new Set(values).size === values.length
  })

// Whether a BYDAY value ("SU", "2SU", "-1SU") selects the day of the month
function matchesWeekday(
  value: string,
  weekday: string,
  day: number,
  length: number
): boolean {
  const [, ordinal, name] = BYDAY_VALUE.exec(value) ?? []
  if (name !== weekday) return false
  if (!ordinal) return true
  const nth = Number(ordinal)
  const index =
    nth > 0 ? Math.ceil(day / 7) : -Math.ceil((length - day + 1) / 7)
  return index === nth
}

// Whether the yearly rule selects the day of the month, as RFC 5545 reads
// BYMONTHDAY and BYDAY in the months of BYMONTH, or else the day of DTSTART
function selectsDay(
  parts: RecurParts,
  dtstart: ICAL.Time,
  [year, month, day]: [number, number, number]
): boolean {
  const length = daysInMonth(year, month)
  const monthDays = parts.BYMONTHDAY ?? []
  const byDay = parts.BYDAY ?? []
  if (!monthDays.length && !byDay.length) return day === dtstart.day
  const weekday = weekdayOf(year, month, day)
  return (
    (!monthDays.length ||
      monthDays.some(n => (n > 0 ? n : length + 1 + n) === day)) &&
    (!byDay.length ||
      byDay.some(value => matchesWeekday(value, weekday, day, length)))
  )
}

// Whether the yearly rule selects a day in at least one kind of year: ical.js
// searches the years one after another for a rule that never selects one
// ("BYMONTH=2;BYMONTHDAY=30;BYDAY=SU"), for seconds
function selectsSomeDay(parts: RecurParts, dtstart: ICAL.Time): boolean {
  const months = parts.BYMONTH ?? [dtstart.month]
  return KINDS_OF_YEAR.some(year =>
    months.some(month =>
      Array.from({ length: daysInMonth(year, month) }, (_, i) => i + 1).some(
        day => selectsDay(parts, dtstart, [year, month, day])
      )
    )
  )
}

const partNames = (parts: RecurParts): string[] =>
  Object.entries(parts)
    .filter(([, values]) => (values as unknown[] | undefined)?.length)
    .map(([name]) => name)

/**
 * Whether the rule has the shape of the observances of a real zone: yearly,
 * on a day of the months of BYMONTH. ical.js steps through every candidate
 * of a rule until one passes its BY parts, with no bound: a daily rule that
 * never matches ("BYMONTH=2;BYMONTHDAY=30") never returns, whatever its COUNT,
 * so its occurrences cannot bound its cost.
 */
function hasZoneShape(recur: ICAL.Recur, dtstart: ICAL.Time): boolean {
  if (recur.freq !== 'YEARLY') return false
  const names = partNames(recur.parts)
  if (names.some(name => !ZONE_PARTS.has(name))) return false
  if (names.length && !names.includes('BYMONTH')) return false
  if (!hasDistinctSelectorsInDomain(recur.parts)) return false
  return selectsSomeDay(recur.parts, dtstart)
}

// An upper bound of the occurrences of a yearly rule of a zone in a year:
// one per BYMONTHDAY, ordinal BYDAY or day of DTSTART, five per bare weekday,
// in each month
function occurrencesPerYear({ parts }: ICAL.Recur): number {
  const months = Math.max(1, parts.BYMONTH?.length ?? 0)
  const byDay = parts.BYDAY ?? []
  const days = parts.BYMONTHDAY?.length
    ? parts.BYMONTHDAY.length
    : byDay.reduce((sum, day) => sum + (/^[+-]?\d/.test(day) ? 1 : 5), 0) || 1
  return Math.min(DAYS_PER_YEAR, months * days)
}

// A COUNT, when present, is a number of occurrences: a positive integer
const hasValidCount = ({ count }: ICAL.Recur): boolean =>
  count === null || count === undefined || isIntegerIn(count, 1, Infinity)

function recurrenceCost(recur: ICAL.Recur, dtstart: ICAL.Time): number {
  if (!hasValidCount(recur) || !hasZoneShape(recur, dtstart)) return Infinity
  const lastYear = Math.min(
    LAST_EXPANDED_YEAR,
    recur.until?.year ?? LAST_EXPANDED_YEAR
  )
  const years = Math.max(0, lastYear - dtstart.year + 1)
  const occurrences = years * occurrencesPerYear(recur)
  return recur.count ? Math.min(recur.count, occurrences) : occurrences
}

const rdateCount = (observance: ICAL.Component): number =>
  observance
    .getAllProperties('rdate')
    .reduce((sum, rdate) => sum + rdate.getValues().length, 0)

// ical.js expands every RRULE of an observance, from its DTSTART: one it
// cannot read, or without a DTSTART to start from, costs Infinity
function observanceCost(observance: ICAL.Component): number {
  const dtstart = observance.getFirstPropertyValue('dtstart')
  const rrules = observance
    .getAllProperties('rrule')
    .map(property => property.getFirstValue())
  const rdates = rdateCount(observance)
  if (!rrules.length) return Math.max(1, rdates)
  if (!(dtstart instanceof ICAL.Time)) return Infinity
  return rrules.reduce<number>(
    (sum, rrule) =>
      sum +
      (rrule instanceof ICAL.Recur ? recurrenceCost(rrule, dtstart) : Infinity),
    rdates
  )
}

/**
 * An upper bound of the changes of offset ical.js expands a VTIMEZONE to, up
 * to MAX_COVERAGE_YEAR: ical.js expands every subcomponent, from its DTSTART,
 * on the main thread and with no limit of its own. A rule without the shape
 * of a real zone (yearly, on days of BYMONTH that some year has), or one that
 * cannot be read, costs Infinity.
 */
export function vtimezoneExpansionCost(vtimezone: ICAL.Component): number {
  try {
    return vtimezone
      .getAllSubcomponents()
      .map(observanceCost)
      .reduce((sum, cost) => sum + cost, 0)
  } catch {
    return Infinity
  }
}
