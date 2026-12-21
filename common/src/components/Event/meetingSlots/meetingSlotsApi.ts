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

function isRules(value: unknown): value is Rules {
  return (
    isRecord(value) &&
    typeof value.durationMinutes === 'number' &&
    (value.dayPart === null ||
      value.dayPart === 'morning' ||
      value.dayPart === 'afternoon') &&
    isStrings(value.excludedDays) &&
    isStrings(value.optional)
  )
}

function isSlot(value: unknown): value is Slot {
  return (
    isRecord(value) &&
    typeof value.start === 'string' &&
    typeof value.end === 'string' &&
    !Number.isNaN(Date.parse(value.start)) &&
    !Number.isNaN(Date.parse(value.end)) &&
    isStrings(value.missing) &&
    isStrings(value.optionalMissing) &&
    isStrings(value.unknown) &&
    isStrings(value.chained)
  )
}

function parseAnswer(raw: unknown): MeetingSlotsAnswer {
  if (
    !isRecord(raw) ||
    typeof raw.understood !== 'boolean' ||
    typeof raw.exact !== 'boolean' ||
    !isPeriod(raw.period) ||
    !isRules(raw.rules) ||
    !Array.isArray(raw.slots) ||
    !raw.slots.every(isSlot)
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
