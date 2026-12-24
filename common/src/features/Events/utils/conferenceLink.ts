import { VObjectProperty } from '@common/features/Calendars/types/CalendarData'
import { getFieldValues } from './jCalUtils'

// X-CONFERENCE of other mailers (#2339): only an http(s) URL is a video link
export const isWebLink = (value: string): boolean => {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

// The first http(s) X-CONFERENCE of a VEVENT, the video link it shows when it
// has no X-OPENPAAS-VIDEOCONFERENCE
export const firstConferenceLink = (
  props: VObjectProperty[]
): string | undefined =>
  getFieldValues(props, 'x-conference')
    .map(([, , , value]) => (typeof value === 'string' ? value.trim() : ''))
    .find(isWebLink)
