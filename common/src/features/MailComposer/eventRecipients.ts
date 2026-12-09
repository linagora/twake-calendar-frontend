import type { CalendarEvent } from '@common/types/EventsTypes'
import { normalizeIdentity, stripMailto } from '@common/utils/normalizeIdentity'

/**
 * Everyone taking part in the event but the user: the organizer, then the
 * attendees, once each, resources (rooms, equipment) left out. The organizer
 * is not always listed among the attendees.
 */
export function computeEventRecipients(
  event: Pick<CalendarEvent, 'organizer' | 'attendee'>,
  userEmail: string
): string[] {
  const participants = [
    ...(event.organizer ? [event.organizer] : []),
    ...(event.attendee ?? []).filter(a => a.cutype !== 'RESOURCE')
  ]
  const seen = new Set([normalizeIdentity(userEmail)])
  const recipients: string[] = []
  for (const { cal_address } of participants) {
    const identity = normalizeIdentity(cal_address)
    if (!identity || seen.has(identity)) continue
    seen.add(identity)
    recipients.push(stripMailto(cal_address).trim())
  }
  return recipients
}
