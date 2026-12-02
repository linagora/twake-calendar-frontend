import { CalendarEvent } from '@common/types/EventsTypes'

// An expanded REPORT gives every occurrence a RECURRENCE-ID, the first one
// included. A series master with its RRULE is the stored object sent back
// unexpanded: the grid never draws it, it draws the occurrences. See #1862.
export function isUnexpandedMaster(event: CalendarEvent): boolean {
  return !!event.repetition?.freq && !event.recurrenceId
}
