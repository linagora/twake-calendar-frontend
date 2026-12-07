import { CalendarEvent } from '@common/types/EventsTypes'

/**
 * The grid is filled by an expanded REPORT, which returns occurrences without
 * the RRULE of their master: a recurring instance therefore reaches the store
 * with no repetition, and that gap justifies fetching the whole event again.
 * An occurrence is told by its RECURRENCE-ID, not by a `/` in its uid: a
 * one-off event may have one in its own UID.
 */
export const lacksSeriesRepetition = (event: CalendarEvent): boolean =>
  !!event.recurrenceId && event.repetition === undefined

/**
 * That same REPORT normalises every time to UTC, and states the zone the event
 * was written in aside, as a VTIMEZONE. Should it not state it at all, reading
 * the event back is the only way to reopen it in the zone it was created with,
 * rather than in the one of the browser.
 */
export const lacksOriginalTimezone = (event: CalendarEvent): boolean =>
  !event.timezone

export const needsFullRead = (event: CalendarEvent): boolean =>
  lacksSeriesRepetition(event) || lacksOriginalTimezone(event)
