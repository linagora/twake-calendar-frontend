import { VObjectProperty } from '@common/features/Calendars/types/CalendarData'
import { parseCalendarEvent } from '@common/features/Events/utils'
import { Calendar } from '@common/types/CalendarTypes'
import { CalendarEvent } from '@common/types/EventsTypes'

// #2350: the de-duplication of attendees was quadratic in their number
describe('parseCalendarEvent attendees', () => {
  const calendar = { id: 'calendar-123' } as Calendar

  function parse(attendees: VObjectProperty[]): CalendarEvent {
    return parseCalendarEvent({
      data: [
        ['uid', {}, 'text', 'event-1'],
        ['dtstart', {}, 'date-time', '2025-07-18T09:00:00Z'],
        ['dtend', {}, 'date-time', '2025-07-18T10:00:00Z'],
        ...attendees
      ] as VObjectProperty[],
      color: {},
      calendar,
      eventURL: '/calendars/test.ics'
    })
  }

  function attendee(email: string, cn?: string): VObjectProperty {
    return [
      'attendee',
      cn ? { cn } : {},
      'cal-address',
      `mailto:${email}`
    ] as VObjectProperty
  }

  it('keeps the first of the attendees sharing an address', () => {
    const event = parse([
      attendee('alice@example.com', 'First'),
      attendee('bob@example.com'),
      attendee('alice@example.com', 'Second')
    ])

    expect(event.attendee.map(a => a.cal_address)).toEqual([
      'alice@example.com',
      'bob@example.com'
    ])
    expect(event.attendee[0].cn).toBe('First')
  })

  it('parses tens of thousands of attendees in linear time, keeping them all', () => {
    const count = 50_000
    const attendees = Array.from({ length: count }, (_, index) =>
      attendee(`user${index}@example.com`)
    )

    const start = performance.now()
    const event = parse(attendees)
    const elapsed = performance.now() - start

    expect(event.attendee).toHaveLength(count)
    expect(elapsed).toBeLessThan(2000)
  })
})
