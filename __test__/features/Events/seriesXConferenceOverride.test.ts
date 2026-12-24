import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import { makeSeriesJCal } from '@common/features/Events/transformers/makeSeriesJCal'
import { CalendarEvent } from '@common/types/EventsTypes'

// #2339: without X-OPENPAAS-VIDEOCONFERENCE, a VEVENT shows its X-CONFERENCE
const MASTER_LINK = 'https://meet.example.com/master'
const OVERRIDE_LINK = 'https://meet.example.com/override'

const master: VCalComponent = [
  'vevent',
  [
    ['uid', {}, 'text', 'series-1'],
    ['dtstart', { tzid: 'Europe/Paris' }, 'date-time', '2030-01-07T10:00:00'],
    ['dtend', { tzid: 'Europe/Paris' }, 'date-time', '2030-01-07T11:00:00'],
    ['rrule', {}, 'recur', { freq: 'WEEKLY', count: 10 }],
    ['x-conference', {}, 'uri', MASTER_LINK]
  ],
  []
]

const override = (conferenceLink: string): VCalComponent => [
  'vevent',
  [
    ['uid', {}, 'text', 'series-1'],
    [
      'recurrence-id',
      { tzid: 'Europe/Paris' },
      'date-time',
      '2030-01-14T10:00:00'
    ],
    ['dtstart', { tzid: 'Europe/Paris' }, 'date-time', '2030-01-14T10:00:00'],
    ['dtend', { tzid: 'Europe/Paris' }, 'date-time', '2030-01-14T11:00:00'],
    ['x-conference', {}, 'uri', conferenceLink]
  ],
  []
]

// A whole-series edit leaving the meeting field as displayed: the master link
const videoconferenceOfOverride = (stored: VCalComponent): unknown[] => {
  const jCal = makeSeriesJCal(
    [master, stored],
    {
      uid: 'series-1',
      calId: 'u/c',
      title: 'Series',
      attendee: [],
      timezone: 'Europe/Paris',
      start: '2030-01-07T09:00:00.000Z',
      end: '2030-01-07T10:00:00.000Z',
      x_openpass_videoconference: MASTER_LINK
    } as unknown as CalendarEvent,
    { removeOverrides: false }
  )
  const [, props] = (jCal[2] as VCalComponent[]).find(
    ([name, vprops]) =>
      name === 'vevent' && vprops.some(([key]) => key === 'recurrence-id')
  ) as VCalComponent
  return props
    .filter(([name]) => name === 'x-openpaas-videoconference')
    .map(([, , , value]) => value)
}

describe('a series save and the X-CONFERENCE link of an override', () => {
  it('does not mask the link of its own of an override', () => {
    expect(videoconferenceOfOverride(override(OVERRIDE_LINK))).toEqual([])
  })

  it('propagates the link to an override sharing the one of the master', () => {
    expect(videoconferenceOfOverride(override(MASTER_LINK))).toEqual([
      MASTER_LINK
    ])
  })
})
