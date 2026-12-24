import { VObjectProperty } from '@common/features/Calendars/types/CalendarData'
import { parseCalendarEvent } from '@common/features/Events/utils'
import { Calendar } from '@common/types/CalendarTypes'
import { CalendarEvent } from '@common/types/EventsTypes'

// #2339: other mailers write the video link in X-CONFERENCE
describe('parseCalendarEvent X-CONFERENCE fallback', () => {
  const calendar = { id: 'calendar-123' } as Calendar
  const xConference = [
    'x-conference',
    {},
    'unknown',
    'https://meet.wsweet.cloud/addc5dbc-b95b-4bc4-8410-834718132755'
  ] as VObjectProperty

  function parse(extra: VObjectProperty[]): CalendarEvent {
    return parseCalendarEvent({
      data: [
        ['uid', {}, 'text', 'event-1'],
        ['dtstart', {}, 'date-time', '2025-07-18T09:00:00Z'],
        ['dtend', {}, 'date-time', '2025-07-18T10:00:00Z'],
        ...extra
      ] as VObjectProperty[],
      color: {},
      calendar,
      eventURL: '/calendars/test.ics'
    })
  }

  it('shows the X-CONFERENCE link when there is no X-OPENPAAS-VIDEOCONFERENCE', () => {
    const event = parse([xConference])

    expect(event.x_openpass_videoconference).toBe(
      'https://meet.wsweet.cloud/addc5dbc-b95b-4bc4-8410-834718132755'
    )
  })

  it('reads the property name case-insensitively', () => {
    const event = parse([
      ['X-CONFERENCE', {}, 'uri', 'https://meet.example.com/abc']
    ] as VObjectProperty[])

    expect(event.x_openpass_videoconference).toBe(
      'https://meet.example.com/abc'
    )
  })

  it('keeps X-OPENPAAS-VIDEOCONFERENCE first, wherever X-CONFERENCE is', () => {
    const own = [
      'x-openpaas-videoconference',
      {},
      'uri',
      'https://visio.twake.app/own'
    ] as VObjectProperty

    expect(parse([xConference, own]).x_openpass_videoconference).toBe(
      'https://visio.twake.app/own'
    )
    expect(parse([own, xConference]).x_openpass_videoconference).toBe(
      'https://visio.twake.app/own'
    )
  })

  it('keeps a link removed here removed: an empty X-OPENPAAS-VIDEOCONFERENCE wins', () => {
    const event = parse([
      ['x-openpaas-videoconference', {}, 'uri', ''],
      xConference
    ] as VObjectProperty[])

    expect(event.x_openpass_videoconference).toBe('')
  })

  it('ignores an X-CONFERENCE that is not a web link', () => {
    const event = parse([
      ['x-conference', {}, 'uri', 'tel:+33123456789']
    ] as VObjectProperty[])

    expect(event.x_openpass_videoconference).toBeUndefined()
  })

  it('takes the first web link of several X-CONFERENCE', () => {
    const event = parse([
      ['x-conference', {}, 'uri', 'tel:+33123456789'],
      ['x-conference', {}, 'uri', 'https://meet.example.com/first'],
      ['x-conference', {}, 'uri', 'https://meet.example.com/second']
    ] as VObjectProperty[])

    expect(event.x_openpass_videoconference).toBe(
      'https://meet.example.com/first'
    )
  })

  it('skips an X-CONFERENCE that is not a parseable URL', () => {
    const event = parse([
      ['x-conference', {}, 'uri', 'https://'],
      ['x-conference', {}, 'uri', 'https://meet.example.com/valid']
    ] as VObjectProperty[])

    expect(event.x_openpass_videoconference).toBe(
      'https://meet.example.com/valid'
    )
  })

  it('keeps X-CONFERENCE in the properties written back', () => {
    const event = parse([xConference])

    expect(event.passthroughProps).toContainEqual(xConference)
  })
})
