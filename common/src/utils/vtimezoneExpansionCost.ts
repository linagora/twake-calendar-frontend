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

type Frequency = ICAL.Recur['freq']
type RecurParts = ICAL.Recur['parts']

// Periods of each frequency in a year. A sub-daily rule is never accepted:
// ical.js steps through every hour, minute or second of the span, whatever
// its BY parts keep
const PERIODS_PER_YEAR: Partial<Record<Frequency, number>> = {
  YEARLY: 1,
  MONTHLY: 12,
  WEEKLY: 53,
  DAILY: 366
}

const SUB_DAILY_PARTS: (keyof RecurParts)[] = ['BYHOUR', 'BYMINUTE', 'BYSECOND']

const DAYS_PER_YEAR = 366
const WEEKDAYS_PER_MONTH = 5
const WEEKDAYS_PER_YEAR = 53

const partLength = (parts: RecurParts, name: keyof RecurParts): number =>
  parts[name]?.length ?? 0

// A BYDAY value with an ordinal ("-1SU") selects one day of the month or
// year, a bare one ("SU") every such weekday of it
function weekdayCount(byDay: string[], perScope: number): number {
  return byDay
    .map(day => (/^[+-]?\d/.test(day) ? 1 : perScope))
    .reduce((sum, count) => sum + count, 0)
}

// The days a BYMONTHDAY or BYYEARDAY part selects, 0 without such a part
const selectedDays = (parts: RecurParts): number =>
  partLength(parts, 'BYMONTHDAY') + partLength(parts, 'BYYEARDAY')

// An upper bound of the days a period of a MONTHLY or YEARLY rule selects
// through its BYDAY and BYWEEKNO parts
function weekBasedDays({ parts, freq }: ICAL.Recur): number {
  const monthScope = freq === 'MONTHLY' || partLength(parts, 'BYMONTH') > 0
  const perScope = monthScope ? WEEKDAYS_PER_MONTH : WEEKDAYS_PER_YEAR
  const weeks = partLength(parts, 'BYWEEKNO')
  const byDay = parts.BYDAY ?? []
  if (byDay.length) return weekdayCount(byDay, weeks || perScope)
  return weeks ? weeks * 7 : 1
}

// An upper bound of the days a period of the rule selects
function daysPerPeriod(recur: ICAL.Recur): number {
  const days = selectedDays(recur.parts)
  if (days) return days
  if (recur.freq === 'DAILY') return 1
  if (recur.freq === 'WEEKLY') return partLength(recur.parts, 'BYDAY') || 1
  return weekBasedDays(recur)
}

// An upper bound of the occurrences of the rule in a year
function occurrencesPerYear(recur: ICAL.Recur): number {
  const periods = PERIODS_PER_YEAR[recur.freq] ?? Infinity
  const interval = Math.max(1, recur.interval || 1)
  const months =
    recur.freq === 'YEARLY'
      ? Math.max(1, partLength(recur.parts, 'BYMONTH'))
      : 1
  return Math.min(
    DAYS_PER_YEAR,
    Math.ceil(periods / interval) * months * daysPerPeriod(recur)
  )
}

const isSubDaily = (recur: ICAL.Recur): boolean =>
  !(recur.freq in PERIODS_PER_YEAR) ||
  SUB_DAILY_PARTS.some(part => partLength(recur.parts, part) > 0)

function recurrenceCost(recur: ICAL.Recur, dtstart: ICAL.Time): number {
  if (isSubDaily(recur)) return Infinity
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

function observanceCost(observance: ICAL.Component): number {
  const dtstart = observance.getFirstPropertyValue('dtstart')
  const rrule = observance.getFirstPropertyValue('rrule')
  const rdates = rdateCount(observance)
  if (!(rrule instanceof ICAL.Recur)) return Math.max(1, rdates)
  if (!(dtstart instanceof ICAL.Time)) return rdates + 1
  return rdates + recurrenceCost(rrule, dtstart)
}

/**
 * An upper bound of the changes of offset ical.js expands a VTIMEZONE to, up
 * to MAX_COVERAGE_YEAR: ical.js expands every subcomponent, from its DTSTART,
 * on the main thread and with no limit of its own. A sub-daily rule, or one
 * that cannot be read, costs Infinity.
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
