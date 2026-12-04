import { fetchCalendar } from '@common/features/Calendars/CalendarDAO'
import type {
  CalendarData,
  VCalComponent,
  VObjectProperty
} from '@common/features/Calendars/types/CalendarData'
import { extractCalendarEvents } from '@common/features/Calendars/utils/extractCalendarEvents'
import { isUnexpandedMaster } from '@common/features/Calendars/utils/isUnexpandedMaster'
import {
  getTzidParam,
  recurrenceInstant
} from '@common/features/Events/transformers/recurrenceInstant'
import { isUtcDtstart } from '@common/features/Events/transformers/parseFetchedEvent'
import { findFieldValue, getFieldValues } from '@common/features/Events/utils'
import type { Calendar } from '@common/types/CalendarTypes'
import type { CalendarEvent } from '@common/types/EventsTypes'
import { browserDefaultTimeZone } from '@common/utils/timezone'
import ICAL from 'ical.js'
import moment from 'moment-timezone'
import {
  createdEvent,
  isIntent,
  NEW_EVENT_INTENT,
  type CreatedEvent
} from './newEventIntent'

/**
 * The intent of the choice of an event, declared in the manifest of the
 * `calendar` app (cozy/cozy-twakecalendar): another app (Twake Chat) lets
 * the user pick an event already in their calendar, to send it to a room or
 * associate it with it.
 */
export const PICK_EVENT_INTENT = {
  action: 'PICK',
  type: NEW_EVENT_INTENT.type
}

/** Whether the intent is the one of the choice (the action in any case) */
export function isPickEventIntent(action: string, type: string): boolean {
  return isIntent(PICK_EVENT_INTENT, action, type)
}

/** How far ahead the events are offered */
const MONTHS_AHEAD = 3

/** An occurrence the user moved or cancelled, in local times of `timeZone` */
export interface RecurrenceOverride {
  recurrenceId: string
  start: string
  end: string
  cancelled: boolean
}

/**
 * The rule of a series (RFC 5545 RRULE), the occurrences left out and those
 * moved or cancelled one by one: local times `YYYY-MM-DDTHH:mm:ss` of the
 * time zone of the event, `YYYY-MM-DD` for an all-day series
 */
export interface Recurrence {
  rrule: string
  exdates: string[]
  overrides: RecurrenceOverride[]
}

/**
 * What the client gets once the user picked an event: the event as CREATE
 * gives it (the master of a series, as stored), plus its recurrence, null
 * for a one-off event
 */
export interface PickedEvent extends CreatedEvent {
  recurrence: Recurrence | null
}

/**
 * The events of the calendars of the user over the next months, as the
 * server expands them: one per occurrence, series masters left out. Reads
 * only; a failed calendar fails the whole list.
 */
export async function fetchComingEvents(
  calendars: Calendar[],
  signal: AbortSignal,
  timeZone: string = browserDefaultTimeZone
): Promise<CalendarEvent[]> {
  // From the start of today in the zone of the user, so that an event running
  // now is sent back whatever the server counts as « in the period ». The
  // period is written without a zone: the earlier of the instant and of the
  // wall clock read as UTC, so that either reading includes today.
  const startOfDay = moment.tz(timeZone).startOf('day')
  const from = moment.utc(
    Math.min(
      startOfDay.valueOf(),
      moment.utc(startOfDay.format(LOCAL)).valueOf()
    )
  )
  const match = {
    start: from.format(API_DATE),
    end: from.add(MONTHS_AHEAD, 'months').format(API_DATE)
  }
  const lists = await Promise.all(
    calendars.map(async cal => {
      const data = (await fetchCalendar(cal, match, signal)) as CalendarData
      const items = data._embedded?.['dav:item']
      return (Array.isArray(items) ? items : []).flatMap(item =>
        extractCalendarEvents(item, { cal, color: cal.color })
      )
    })
  )
  return lists.flat().filter(event => !isUnexpandedMaster(event))
}

// The stored UID: an occurrence is keyed `<uid>/<instant>` in the store
export function uidOf(event: CalendarEvent): string {
  return event.recurrenceId
    ? event.uid.slice(0, event.uid.lastIndexOf('/'))
    : event.uid
}

/** The time zone and the all-day flag, which always go together */
interface Zone {
  timeZone: string
  allday?: boolean
}

/** A date or an instant in a zone, with the TZID it was written with */
interface Stamp extends Zone {
  value: string | number
  tzid?: string
}

const zoneOf = (event: CalendarEvent, user: Zone): Zone => ({
  ...user,
  allday: event.allday
})

// An all-day date is a day of the zone of the user, not of UTC
const instantOf = ({ value, allday, timeZone }: Stamp): number =>
  (allday ? moment.tz(value, timeZone) : moment(value)).valueOf()

// A timed event without DTEND nor DURATION ends when it starts (RFC 5545
// §3.6.1): its end in the model, 30 minutes later, is for display only
const isOver = (event: CalendarEvent, now: number, zone: Zone): boolean =>
  instantOf({
    ...zone,
    value: event.implicitEnd ? event.start : (event.end ?? event.start)
  }) <= now

/**
 * What the user may pick: the events not yet over (a running one counts),
 * none cancelled, soonest first, a series once, at its next occurrence.
 * Each event is keyed by its stored UID (uidOf). `timeZone` is the one of
 * the user: an all-day event ends at its midnight.
 */
export function comingEvents(
  events: CalendarEvent[],
  now: number,
  timeZone: string = browserDefaultTimeZone
): CalendarEvent[] {
  const seen = new Set<string>()
  const user = { timeZone }
  return events
    .filter(
      event =>
        event.status !== 'CANCELLED' && !isOver(event, now, zoneOf(event, user))
    )
    .sort(
      (a, b) =>
        instantOf({ ...zoneOf(a, user), value: a.start }) -
        instantOf({ ...zoneOf(b, user), value: b.start })
    )
    .filter(event => {
      const uid = uidOf(event)
      if (seen.has(uid)) return false
      seen.add(uid)
      return true
    })
}

const LOCAL = 'YYYY-MM-DDTHH:mm:ss'
const API_DATE = 'YYYYMMDDTHHmmss'
const DAY = 'YYYY-MM-DD'

// A date or an instant, as the local time of the zone (a date for all-day)
function localTime({ value, allday, timeZone }: Stamp): string {
  return allday
    ? moment.utc(value).format(DAY)
    : moment.tz(value, timeZone).format(LOCAL)
}

// A RECURRENCE-ID or EXDATE as stored: a local time, or UTC
function localValue(stamp: Stamp): string {
  const { value, tzid, timeZone } = stamp
  if (stamp.allday) return moment.utc(value).format(DAY)
  return localTime({
    timeZone,
    value: recurrenceInstant(String(value), tzid, timeZone)
  })
}

// The RRULE as stored (every part: BYSETPOS, BYMONTHDAY...), written by
// ical.js from its jCal value, UNTIL included in the form of RFC 5545
function rruleOf(props: VObjectProperty[]): string {
  return ICAL.Recur.fromData(
    findFieldValue(props, 'rrule')?.[3] as Parameters<
      typeof ICAL.Recur.fromData
    >[0]
  ).toString()
}

// The EXDATEs as stored, each in the TZID it was written with; one property
// may hold several values
function exdatesOf(props: VObjectProperty[], zone: Zone): string[] {
  return getFieldValues(props, 'exdate').flatMap(prop =>
    (prop.slice(3) as string[]).map(value =>
      localValue({ ...zone, value, tzid: getTzidParam(prop[1]) })
    )
  )
}

// The master VEVENT of the raw calendar object: the one without a
// RECURRENCE-ID
function masterComponent(
  components: VCalComponent[]
): VCalComponent | undefined {
  return components.find(
    ([name, props]) =>
      name.toLowerCase() === 'vevent' && !findFieldValue(props, 'recurrence-id')
  )
}

// A DTSTART in UTC stays in UTC, as parseFetchedEvent reads it: the parsed
// master has no zone for it, and getEventByUid's reducer then stamps the
// browser's on that very object. Else as the store does for an event the
// server gave no zone.
function zoneOfMaster(master: CalendarEvent, stored?: VCalComponent): string {
  if (stored && isUtcDtstart(stored)) return 'UTC'
  return master.timezone || browserDefaultTimeZone
}

function recurrenceOf(
  master: CalendarEvent,
  props: VObjectProperty[],
  overrides: CalendarEvent[]
): Recurrence {
  const zone = { timeZone: master.timezone, allday: master.allday }
  return {
    rrule: rruleOf(props),
    exdates: exdatesOf(props, zone),
    overrides: overrides.map(override => ({
      recurrenceId: localValue({
        ...zone,
        value: override.recurrenceId as string,
        tzid: override.recurrenceTzid
      }),
      start: localTime({ ...zone, value: override.start }),
      end: localTime({ ...zone, value: override.end ?? override.start }),
      cancelled: override.status === 'CANCELLED'
    }))
  }
}

/**
 * The result of the intent for the event of that UID, read as stored (a
 * series with its master and its overrides): CREATE's result of the master,
 * plus its recurrence. Null when the master is not there.
 */
export function pickedEvent(
  events: CalendarEvent[],
  uid: string,
  components: VCalComponent[] = []
): PickedEvent | null {
  const master = events.find(event => event.uid === uid && !event.recurrenceId)
  if (!master) return null
  const stored = masterComponent(components)
  const zoned = { ...master, timezone: zoneOfMaster(master, stored) }
  const overrides = events.filter(event => event.recurrenceId)
  const props = stored?.[1] ?? []
  const created = createdEvent(zoned)
  return {
    ...created,
    // Stored, an all-day event has dates; CREATE's result has instants
    ...(master.allday && {
      start: moment.utc(created.start).toISOString(),
      end: moment.utc(created.end).toISOString()
    }),
    recurrence:
      master.repetition?.freq && findFieldValue(props, 'rrule')
        ? recurrenceOf(zoned, props, overrides)
        : null
  }
}
