/**
 * Utility functions for video conference meeting generation
 */

import {
  resolveUriTemplate,
  type UriTemplateContext
} from '@linagora/twake-utils'

const MEETING_ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz'
// Largest multiple of the alphabet size that fits in a byte: bytes at or
// above it are redrawn so that every letter is equally likely.
const UNBIASED_BYTE_LIMIT =
  Math.floor(256 / MEETING_ID_ALPHABET.length) * MEETING_ID_ALPHABET.length

const randomLetter = (): string => {
  const byte = new Uint8Array(1)
  do {
    crypto.getRandomValues(byte)
  } while (byte[0] >= UNBIASED_BYTE_LIMIT)
  return MEETING_ID_ALPHABET[byte[0] % MEETING_ID_ALPHABET.length]
}

const randomSegment = (length: number): string =>
  Array.from({ length }, randomLetter).join('')

/**
 * Generate a random meeting ID in format xxx-xxxx-xxx.
 *
 * The ID is the only secret of a video-conference room, so its letters are
 * drawn from the Web Crypto API, never from the predictable Math.random.
 * @returns {string} Random meeting ID
 */
export function generateMeetingId(): string {
  return `${randomSegment(3)}-${randomSegment(4)}-${randomSegment(3)}`
}

/**
 * Context used to resolve the template expressions of VIDEO_CONFERENCE_BASE_URL.
 */
export type VisioTemplateContext = UriTemplateContext

/**
 * Resolve a URI-template (RFC 6570 style) VIDEO_CONFERENCE_BASE_URL.
 *
 * See {@link resolveUriTemplate} for the list of supported expressions.
 */
export function resolveVisioTemplate(
  template: string,
  context: VisioTemplateContext
): string {
  return resolveUriTemplate(template, context)
}

/**
 * Generate a complete meeting link from the VIDEO_CONFERENCE_BASE_URL template.
 */
export function generateMeetingLink(
  context: VisioTemplateContext = {},
  baseUrl?: string
): string {
  const template = baseUrl || window.VIDEO_CONFERENCE_BASE_URL
  if (!template) return ''

  const base = resolveUriTemplate(template, context)
  const meetingId = generateMeetingId()
  return `${base}/${meetingId}`
}
