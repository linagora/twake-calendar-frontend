import { hasFreeBusyConflict } from '@common/components/Attendees/useFreeBusy'
import { extractCalendarHrefs } from '@common/utils/extractCalendarHrefs'
import { extractEventBaseUuid } from '@common/utils/extractEventBaseUuid'
import { fetchCalendars } from '@common/features/Calendars/CalendarDAO'
import {
  BusyRange,
  parseFreeBusy
} from '@common/components/Event/meetingSlots/meetingSlots'
import {
  fetchFreeBusyPost,
  fetchFreeBusyReports,
  FreeBusyPostQuery
} from './FreeBusyDao'

/**
 * Whether a user is busy over a window, read in each of their calendars.
 * A conflict anywhere is busy; free needs every calendar read, and at least
 * one to read: what nobody could read is null (unknown), never free.
 */
export async function getFreeBusyForAddedAttendee(
  userId: string,
  start: string,
  end: string
): Promise<boolean | null> {
  const calendars = await fetchCalendars(
    userId,
    'withFreeBusy=true&withRights=true'
  )
  const hrefs = extractCalendarHrefs(calendars)
  if (hrefs.length === 0) return null

  const results = await fetchFreeBusyReports({ hrefs, start, end })
  if (results.some(data => (data ? hasFreeBusyConflict(data) : false)))
    return true
  return results.every(Boolean) ? false : null
}

interface CalendarFreeBusy {
  id: string
  busy?: unknown
}

interface UserFreeBusy {
  id: string
  calendars?: CalendarFreeBusy[]
}
interface FreeBusyPayload {
  users?: UserFreeBusy[]
}

function busyOf(user: UserFreeBusy | undefined): boolean | null {
  const calendars = user?.calendars ?? []
  if (calendars.length === 0) return null
  if (calendars.some(c => Array.isArray(c.busy) && c.busy.length > 0))
    return true
  return calendars.every(c => Array.isArray(c.busy)) ? false : null
}

export async function getFreeBusyForEventAttendees(
  userIds: string[],
  start: string,
  end: string,
  eventUid: string
): Promise<Record<string, boolean | null>> {
  // Busy periods carry no uid: the server excludes the edited event itself,
  // matching on the uid of the master event, not the one of an occurrence.
  const query: FreeBusyPostQuery = {
    userIds,
    start,
    end,
    eventUid: extractEventBaseUuid(eventUid)
  }
  const payload = (await fetchFreeBusyPost(query)) as FreeBusyPayload
  const users = Array.isArray(payload.users) ? payload.users : []
  return Object.fromEntries(
    userIds.map(id => [id, busyOf(users.find(u => u.id === id))])
  )
}

/**
 * The busy ranges of each user over a window, in one request, with neither
 * uid nor title. A user whose calendar cannot be read has no entry.
 */
export async function getBusyRanges(
  userIds: string[],
  start: string,
  end: string,
  eventUid?: string | null,
  timezone?: string
): Promise<Record<string, BusyRange[]>> {
  const payload = await fetchFreeBusyPost({
    userIds,
    start,
    end,
    eventUid: eventUid ? extractEventBaseUuid(eventUid) : undefined,
    timezone
  })
  return parseFreeBusy(payload)
}
