import { formatDateInTimezone } from '@common/components/Event/utils/dateTimeFormatters'
import { dayZoneOf } from '@common/features/Search/searchResultsComponents'
import type { CalendarEvent } from '@common/types/EventsTypes'

/**
 * What the list needs to say "today" and "now": read once, when the events
 * were loaded, so that the list never changes under the user's hands.
 */
export interface PickClock {
  /** When the list was read, in ms since the epoch */
  now: number
  /** The day of `now` in the zone of the user, `YYYY-MM-DD` */
  todayKey: string
  timeZone: string
}

/** The events of one day, soonest first */
export interface DayGroup {
  /** `YYYY-MM-DD` */
  key: string
  events: CalendarEvent[]
}

/** The clock of a list read at `now` for a user in `timeZone` */
export function clockOf(now: number, timeZone: string): PickClock {
  return {
    now,
    timeZone,
    todayKey: formatDateInTimezone(new Date(now), timeZone)
  }
}

/**
 * The day an event starts, `YYYY-MM-DD`: an all-day event starts at UTC
 * midnight of its day, whatever the zone of the user (dayZoneOf).
 */
export function startDayOf(event: CalendarEvent, timeZone: string): string {
  return formatDateInTimezone(
    new Date(event.start),
    dayZoneOf(!!event.allday, timeZone)
  )
}

/** Whether the event has started when the list was read */
export function isRunning(event: CalendarEvent, clock: PickClock): boolean {
  if (startDayOf(event, clock.timeZone) > clock.todayKey) return false
  return !!event.allday || Date.parse(event.start) <= clock.now
}

/**
 * The events under the day they are listed in, in the order they come (the
 * list is already soonest first). One that runs since an earlier day is
 * listed under today: it is still there to choose.
 */
export function groupByDay(
  events: CalendarEvent[],
  clock: PickClock
): DayGroup[] {
  const groups = new Map<string, CalendarEvent[]>()
  for (const event of events) {
    const startDay = startDayOf(event, clock.timeZone)
    const key = startDay < clock.todayKey ? clock.todayKey : startDay
    groups.set(key, [...(groups.get(key) ?? []), event])
  }
  return [...groups].map(([key, dayEvents]) => ({ key, events: dayEvents }))
}
