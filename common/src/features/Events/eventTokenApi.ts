import { api } from '@common/utils/apiUtils'

export type EventTokenRight = 'VIEW' | 'ADD_ATTENDEE'

export interface EventTokenDto {
  eventToken: string
  right: EventTokenRight
  expiration?: string
}

export interface EventResourcePath {
  calendarHomeId: string
  calendarId: string
  eventId: string
}

const EVENT_RESOURCE_PATH_REGEX =
  /^\/?calendars\/([^/]+)\/([^/]+)\/([^/]+)\.ics$/

export function parseEventResourcePath(
  eventUrl: string
): EventResourcePath | null {
  const match = eventUrl.match(EVENT_RESOURCE_PATH_REGEX)
  if (!match) return null
  return {
    calendarHomeId: match[1],
    calendarId: match[2],
    eventId: match[3]
  }
}

function eventTokensEndpoint(eventUrl: string): string {
  const parsed = parseEventResourcePath(eventUrl)
  if (!parsed) {
    throw new Error(`Invalid event resource URL: ${eventUrl}`)
  }
  const { calendarHomeId, calendarId, eventId } = parsed
  return `api/events/${calendarHomeId}/${calendarId}/${eventId}/eventTokens`
}

export async function listEventTokens(
  eventUrl: string
): Promise<EventTokenDto[]> {
  return api.get(eventTokensEndpoint(eventUrl)).json<EventTokenDto[]>()
}

export async function createEventToken(
  eventUrl: string,
  right: EventTokenRight
): Promise<EventTokenDto> {
  return api
    .post(eventTokensEndpoint(eventUrl), { json: { right } })
    .json<EventTokenDto>()
}

export async function getOrCreateEventAddAttendeeToken(
  eventUrl: string
): Promise<string> {
  const existingTokens = await listEventTokens(eventUrl)
  const existing = existingTokens.find(
    token => token.right === 'ADD_ATTENDEE' && token.expiration === undefined
  )
  if (existing) {
    return existing.eventToken
  }
  const created = await createEventToken(eventUrl, 'ADD_ATTENDEE')
  return created.eventToken
}

export function buildSharedEventUrl(
  publicPageBase: string,
  eventToken: string
): URL {
  const base = publicPageBase.replace(/\/+$/, '')
  const url = new URL(`${base}/sharedEvents`)
  url.searchParams.set('eventToken', eventToken)
  return url
}
