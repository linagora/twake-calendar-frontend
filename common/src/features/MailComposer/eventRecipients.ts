import type { CalendarEvent } from '@common/types/EventsTypes'
import {
  decodeAddress,
  normalizeIdentity,
  stripMailto
} from '@common/utils/normalizeIdentity'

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
  // Compared decoded: "alice%2Bops@example.com" is alice+ops@example.com. An
  // address that cannot be decoded is compared as written, not left out
  const identityOf = (address: string): string => {
    const identity = normalizeIdentity(address)
    return decodeAddress(identity) || identity
  }
  const seen = new Set([identityOf(userEmail)])
  const recipients: string[] = []
  for (const { cal_address } of participants) {
    const identity = identityOf(cal_address)
    if (!identity || seen.has(identity)) continue
    seen.add(identity)
    recipients.push(stripMailto(cal_address).trim())
  }
  return recipients
}
