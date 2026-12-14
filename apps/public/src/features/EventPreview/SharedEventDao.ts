import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { EventTokenRight } from '@common/features/Events/eventTokenApi'
import { PartStat } from '@common/features/User/models/attendee'
import { api } from '@common/utils/apiUtils'

export type SharedEventParticipationStatus = Exclude<PartStat, 'NEEDS-ACTION'>

export interface SharedEventResponse {
  eventJSON: VCalComponent
}

export interface EventTokenRightResponse {
  right: EventTokenRight
}

export async function fetchEventTokenRight(
  eventToken: string
): Promise<EventTokenRightResponse> {
  return api
    .get(`api/eventTokens/${encodeURIComponent(eventToken)}`)
    .json<EventTokenRightResponse>()
}

export async function fetchSharedEvent(
  eventToken: string
): Promise<SharedEventResponse> {
  const params = new URLSearchParams({ eventToken })
  return api.get(`api/events?${params.toString()}`).json<SharedEventResponse>()
}

export async function addAttendeeToSharedEvent(
  eventToken: string,
  mailAddress: string,
  participationStatus: SharedEventParticipationStatus
): Promise<void> {
  const params = new URLSearchParams({ eventToken })
  await api.post(`api/events/addAttendee?${params.toString()}`, {
    json: { mailAddress, participationStatus }
  })
}
