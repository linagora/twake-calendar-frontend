import moment from 'moment-timezone'
import type { BusyRange } from './meetingSlots'

type Translate = (key: string, options?: Record<string, unknown>) => string

const DAY_START_HOUR = 9
const DAY_END_HOUR = 18

export function joinNames(names: string[], lang: string): string {
  return new Intl.ListFormat(lang, { type: 'conjunction' }).format(names)
}

export function durationLabel(minutes: number, t: Translate): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return t('findSlot.durationMinutes', { minutes })
  if (rest === 0) return t('findSlot.durationHours', { hours })
  return t('findSlot.durationHoursMinutes', {
    hours,
    minutes: String(rest).padStart(2, '0')
  })
}

/** « Jeudi 7 janvier », in the zone of the event */
export function dayLabel(iso: string, lang: string, timeZone: string): string {
  const label = new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone
  }).format(new Date(iso))
  return label.charAt(0).toLocaleUpperCase(lang) + label.slice(1)
}

export function timeRange(
  start: string,
  end: string,
  timeZone: string,
  t: Translate
): string {
  return t('findSlot.slot.timeRange', {
    start: moment.tz(start, timeZone).format('HH:mm'),
    end: moment.tz(end, timeZone).format('HH:mm')
  })
}

/** « 4 – 8 janvier »: the working days of the week that starts on `monday` */
export function weekLabel(monday: string, lang: string): string {
  const day = (offset: number): Date =>
    moment.utc(monday).add(offset, 'days').toDate()
  return new Intl.DateTimeFormat(lang, {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC'
  }).formatRange(day(0), day(4))
}

/** The weekday of a `YYYY-MM-DD` day, lower case, as « pas vendredi » */
export function weekdayName(day: string, lang: string): string {
  return new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    timeZone: 'UTC'
  }).format(moment.utc(day).toDate())
}

/**
 * A range as left and width in percent of the 9 h to 18 h strip of the day of
 * `day`, in the zone of the event; null outside the strip.
 */
export function stripBlock(
  range: BusyRange,
  day: string,
  timeZone: string
): { left: number; width: number } | null {
  const midnight = moment.tz(day, timeZone).startOf('day')
  const from = midnight.clone().hour(DAY_START_HOUR).valueOf()
  const to = midnight.clone().hour(DAY_END_HOUR).valueOf()
  const percent = (iso: string): number =>
    ((Math.min(Math.max(Date.parse(iso), from), to) - from) / (to - from)) * 100
  const left = percent(range.start)
  const width = percent(range.end) - left
  return width > 0 ? { left, width } : null
}

const dayOf = (day: string): Date => moment.utc(day).toDate()

/** « mardi 5 janvier », or « mardi 5 » when the month is said after */
export function periodDay(day: string, lang: string, withMonth = true): string {
  return new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    day: 'numeric',
    ...(withMonth ? { month: 'long' as const } : {}),
    timeZone: 'UTC'
  }).format(dayOf(day))
}
