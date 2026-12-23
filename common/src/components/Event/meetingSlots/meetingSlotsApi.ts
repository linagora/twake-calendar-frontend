import { getAccessToken } from '@linagora/twake-oidc'
import type {
  MeetingSlotsAnswer,
  MeetingSlotsRequest,
  Period,
  Rules,
  Slot
} from './meetingSlots'

export class MeetingSlotsError extends Error {
  constructor(readonly kind: 'rateLimited' | 'failed') {
    super(kind)
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(v => typeof v === 'string')

const isPeriod = (value: unknown): value is Period =>
  isRecord(value) &&
  typeof value.start === 'string' &&
  typeof value.end === 'string'

const isDayPart = (value: unknown): value is Rules['dayPart'] =>
  value === null || value === 'morning' || value === 'afternoon'

function isRules(value: unknown): value is Rules {
  return (
    isRecord(value) &&
    typeof value.durationMinutes === 'number' &&
    isDayPart(value.dayPart) &&
    isStrings(value.excludedDays) &&
    isStrings(value.optional)
  )
}

const isDateString = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value))

function isSlot(value: unknown): value is Slot {
  return (
    isRecord(value) &&
    isDateString(value.start) &&
    isDateString(value.end) &&
    isStrings(value.missing) &&
    isStrings(value.optionalMissing) &&
    isStrings(value.unknown) &&
    isStrings(value.chained)
  )
}

const isSlots = (value: unknown): value is Slot[] =>
  Array.isArray(value) && value.every(isSlot)

function hasFlags(
  raw: Record<string, unknown>
): raw is Record<string, unknown> & { understood: boolean; exact: boolean } {
  return typeof raw.understood === 'boolean' && typeof raw.exact === 'boolean'
}

function parseAnswer(raw: unknown): MeetingSlotsAnswer {
  if (
    !isRecord(raw) ||
    !hasFlags(raw) ||
    !isPeriod(raw.period) ||
    !isRules(raw.rules) ||
    !isSlots(raw.slots)
  ) {
    throw new MeetingSlotsError('failed')
  }
  return {
    understood: raw.understood,
    exact: raw.exact,
    period: raw.period,
    rules: raw.rules,
    slots: raw.slots
  }
}

/**
 * Asks Twake Harness for slots. The user's token goes to HARNESS_BASE_URL
 * alone: this is a plain fetch, not the calendar `api` helper, which would
 * prefix the calendar's URL. Nothing of the request is logged.
 */
export async function requestMeetingSlots(
  request: MeetingSlotsRequest,
  signal: AbortSignal
): Promise<MeetingSlotsAnswer> {
  const token = getAccessToken()
  if (!window.HARNESS_BASE_URL || !token) throw new MeetingSlotsError('failed')
  const response = await fetch(
    `${window.HARNESS_BASE_URL.replace(/\/+$/, '')}/v1/meeting-slots`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(request),
      signal
    }
  )
  if (response.status === 429) throw new MeetingSlotsError('rateLimited')
  if (!response.ok) throw new MeetingSlotsError('failed')
  return parseAnswer(await response.json())
}
