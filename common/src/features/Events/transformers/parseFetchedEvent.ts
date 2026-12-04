import {
  VCalComponent,
  VObjectProperty
} from '@common/features/Calendars/types/CalendarData'
import { parseCalendarEvent } from '@common/features/Events/utils'
import { Calendar } from '@common/types/CalendarTypes'
import { CalendarEvent } from '@common/types/EventsTypes'
import {
  convertEventDateTimeToISO,
  isMomentZone,
  resolveTimezoneId,
  withStoredTimezones
} from '@common/utils/timezone'
import ICAL from 'ical.js'
import { getTzidParam } from './recurrenceInstant'
import { otherStoredVtimezones } from './seriesVtimezones'

export function filterComponents(
  eventical: VCalComponent,
  componentName: string
): VCalComponent[] {
  return (eventical[2] ?? []).filter(
    ([name]) => name.toLowerCase() === componentName
  )
}

function selectTargetVevent(
  vevents: VCalComponent[],
  isMaster?: boolean
): VCalComponent | undefined {
  if (!isMaster) {
    return vevents[0]
  }
  const master = vevents.find(
    ([, props]) => !props.find(([k]) => k.toLowerCase() === 'recurrence-id')
  )
  return master ?? vevents[0]
}

function resolveTimezoneFromVTimezone(
  vtimezones: VCalComponent[]
): string | undefined {
  if (vtimezones.length === 0) {
    return undefined
  }
  const tzidProp = vtimezones[0][1].find(([k]) => k.toLowerCase() === 'tzid')
  if (!tzidProp?.[3]) {
    return undefined
  }
  return resolveTimezoneId(tzidProp[3] as string) ?? undefined
}

// A custom VTIMEZONE (one moment-timezone does not know) next to a UTC DTSTART
// does not define the zone of the event: the series would otherwise be
// rewritten in that zone, and its occurrences move across its DST changes
function vtimezoneOfTheEvent(
  timezoneFromVTimezone: string | undefined,
  timezoneFromUtcValue: string | undefined
): string | undefined {
  return timezoneFromUtcValue && !isMomentZone(timezoneFromVTimezone)
    ? undefined
    : timezoneFromVTimezone
}

function findDtstart(targetVevent: VCalComponent): VObjectProperty | undefined {
  return targetVevent[1].find(([k]) => k.toLowerCase() === 'dtstart')
}

function resolveTimezoneFromDtstartTzid(
  targetVevent: VCalComponent
): string | undefined {
  const dtstart = findDtstart(targetVevent)
  return resolveTimezoneId(
    getTimeZone(dtstart?.[1] as Record<string, string> | undefined)
  )
}

// The stored VTIMEZONEs of the TZIDs other than the one of DTSTART, which the
// event model does not hold (an X-MS-OLK-ORIGINALSTART for example): a save
// writes them back when they are still referenced. See #2178.
function storedVtimezonesOfOtherZones(
  targetVevent: VCalComponent,
  vtimezones: VCalComponent[]
): Pick<CalendarEvent, 'storedVtimezones'> {
  const ownTzid = getTzidParam(findDtstart(targetVevent)?.[1])
  const storedVtimezones = otherStoredVtimezones(
    targetVevent,
    vtimezones,
    ownTzid
  )
  return storedVtimezones.length > 0 ? { storedVtimezones } : {}
}

export function isUtcDtstart(targetVevent: VCalComponent): boolean {
  const dtstartValue = findDtstart(targetVevent)?.[3]
  return typeof dtstartValue === 'string' && dtstartValue.endsWith('Z')
}

function getTimeZone(
  dtstartParams: Record<string, string> | undefined
): string | undefined {
  return (
    dtstartParams?.['tzid'] ??
    dtstartParams?.['TZID'] ??
    dtstartParams?.['Tzid'] ??
    dtstartParams?.['tZid'] ??
    dtstartParams?.['tzId']
  )
}

function applyTimezoneToDateFields(
  eventjson: CalendarEvent,
  timezone: string
): void {
  if (eventjson.allday) {
    return
  }
  const startISO = convertEventDateTimeToISO(eventjson.start, timezone)
  const endISO = convertEventDateTimeToISO(eventjson.end, timezone)

  if (startISO) {
    eventjson.start = startISO
  }
  if (endISO) {
    eventjson.end = endISO
  }
  // A floating snapshot would be read in the zone of the browser (#2108)
  if (eventjson.implicitEnd && eventjson.end) {
    eventjson.implicitEnd = { start: eventjson.start, end: eventjson.end }
  }
}

export function parseFetchedEvent(
  event: CalendarEvent,
  eventData: VCalComponent | string,
  isMaster?: boolean
): CalendarEvent {
  const eventical =
    typeof eventData === 'string'
      ? (ICAL.parse(eventData) as VCalComponent)
      : eventData
  const vevents = filterComponents(eventical, 'vevent')
  const vtimezones = filterComponents(eventical, 'vtimezone')

  const targetVevent = selectTargetVevent(vevents, isMaster)
  if (!targetVevent) {
    return event
  }

  // The TZID of DTSTART is the zone the event is written in, and wins over the
  // first VTIMEZONE of the object: a calendar object may bundle several, the
  // first one being another zone than the one of the event. Reading that one
  // made a drag and drop rewrite the event in it (#1547), where the grid and
  // the form, which trust DTSTART first, kept the zone of the event.
  const timezoneFromDtstart = resolveTimezoneFromDtstartTzid(targetVevent)
  const timezoneFromUtcValue = isUtcDtstart(targetVevent) ? 'UTC' : undefined
  const timezoneFromVTimezone = vtimezoneOfTheEvent(
    resolveTimezoneFromVTimezone(vtimezones),
    timezoneFromUtcValue
  )

  // A custom zone is only defined by its VTIMEZONE: read the instants with it
  return withStoredTimezones(vtimezones, () => {
    const eventjson = parseCalendarEvent({
      data: targetVevent[1],
      color: event.color ?? {},
      calendar: { id: event?.calId } as Calendar,
      eventURL: event.URL,
      valarms: filterComponents(targetVevent, 'valarm')
    })

    const finalTimezone =
      timezoneFromDtstart ??
      timezoneFromVTimezone ??
      timezoneFromUtcValue ??
      eventjson.timezone ??
      'UTC'

    eventjson.timezone = finalTimezone
    applyTimezoneToDateFields(eventjson, finalTimezone)

    return {
      ...event,
      ...eventjson,
      timezone: finalTimezone,
      ...storedVtimezonesOfOtherZones(targetVevent, vtimezones)
    }
  })
}
