import * as appHooks from '@common/app/hooks'
import { AppDispatch } from '@common/app/store'
import { InfoRow } from '@common/components/Event/InfoRow'
import {
  stringAvatar,
  stringToColor
} from '@common/components/Event/utils/eventUtils'
import EventPreviewModal from '@common/components/EventPreview'
import { UNDO_DURATION } from '@common/components/UndoableActions/UndoableActionsProvider'
import * as eventThunks from '@common/features/Calendars/CalendarSlice'
import * as EventDao from '@common/features/Events/EventDao'
import { AccessRight, DelegationAccess } from '@common/types/CalendarTypes'
import { VCalComponent } from '@common/features/Calendars/types/CalendarData'
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor
} from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'
import { userAttendee } from '@common/features/User/models/attendee'

// Stored event jCal returned by the server (Europe/Paris). A PARTSTAT update
// must patch this in place, so it is what fetchEventJCal resolves to in the
// RSVP tests below.
const storedEventJCal = (): VCalComponent =>
  [
    'vcalendar',
    [],
    [
      [
        'vevent',
        [
          ['uid', {}, 'text', 'event1'],
          [
            'dtstart',
            { tzid: 'Europe/Paris' },
            'date-time',
            '2025-01-15T11:00:00'
          ],
          [
            'attendee',
            { partstat: 'NEEDS-ACTION', cutype: 'INDIVIDUAL' },
            'cal-address',
            'mailto:test@test.com'
          ]
        ],
        []
      ]
    ]
  ] as unknown as VCalComponent

const sentPartstat = (jCal: VCalComponent): string | undefined => {
  const vevent = (jCal[2] as VCalComponent[]).find(c => c[0] === 'vevent')
  const props = (vevent?.[1] ?? []) as Array<
    [string, Record<string, string>, string, string]
  >
  const attendee = props.find(p => p[0] === 'attendee')
  return attendee?.[1]?.partstat
}

describe('Event Preview Display', () => {
  const mockOnClose = vi.fn()
  const day = new Date('2025-01-15T10:00:00.000Z') // Fixed date in UTC: Jan 15, 2025 10:00 AM UTC

  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    window.MAIL_SPA_URL = null
  })

  const preloadedState = {
    user: {
      userData: {
        sub: 'test',
        email: 'test@test.com',
        sid: 'aiYbWZSk2g0F+LrQeD7Dg4QcUMR8R/zTZdZBiA7N6Ro',
        openpaasId: '667037022b752d0026472254'
      },
      organiserData: {
        cn: 'test',
        cal_address: 'test@test.com'
      }
    },
    calendars: {
      list: {
        '667037022b752d0026472254/cal1': {
          id: '667037022b752d0026472254/cal1',
          name: 'Calendar',
          color: '#FF0000',
          events: {
            event1: {
              uid: 'event1',
              title: 'Test Event',
              calId: '667037022b752d0026472254/cal1',
              start: day.toISOString(),
              end: day.toISOString(),
              organizer: { cn: 'test', cal_address: 'test@test.com' },
              attendee: [
                {
                  cn: 'test',
                  cal_address: 'test@test.com',
                  partstat: 'NEEDS-ACTION',
                  rsvp: 'TRUE',
                  role: 'REQ-PARTICIPANT',
                  cutype: 'INDIVIDUAL'
                },
                {
                  cn: 'John',
                  cal_address: 'john@test.com',
                  partstat: 'NEEDS-ACTION',
                  rsvp: 'TRUE',
                  role: 'REQ-PARTICIPANT',
                  cutype: 'INDIVIDUAL'
                },
                {
                  cn: 'Projector Room',
                  cal_address: 'room1@test.com',
                  partstat: 'ACCEPTED',
                  rsvp: 'TRUE',
                  role: 'REQ-PARTICIPANT',
                  cutype: 'RESOURCE'
                }
              ]
            },
            event2: {
              uid: 'event2',
              title: 'Test Event',
              calId: '667037022b752d0026472254/cal1',
              start: day.toISOString(),
              end: day.toISOString(),
              organizer: { cn: 'test', cal_address: 'test@test.com' }
            },
            event3: {
              uid: 'event3',
              calId: '667037022b752d0026472254/cal1',
              start: day.toISOString(),
              end: day.toISOString(),
              organizer: { cn: 'test', cal_address: 'test@test.com' }
            },
            event4: {
              uid: 'event4',
              calId: '667037022b752d0026472254/cal1',
              start: day.toISOString(),
              end: day.toISOString()
            }
          },
          owner: { emails: ['test@test.com'] }
        },
        'otherCal/cal': {
          id: 'otherCal/cal',
          name: 'Calendar 1',
          color: '#FF0000',
          owner: { emails: ['other@test.com'] },
          events: {
            event1: {
              uid: 'event1',
              calId: 'otherCal/cal',
              title: 'Test Event Other cal',
              start: day.toISOString(),
              end: day.toISOString(),
              organizer: { cn: 'john', cal_address: 'john@test.com' }
            },
            event2: {
              uid: 'event2',
              calId: 'otherCal/cal',
              start: day.toISOString(),
              end: day.toISOString()
            }
          }
        }
      },
      pending: false
    }
  }

  it('renders correctly event data', () => {
    const originalToLocaleString = Date.prototype.toLocaleString

    vi.spyOn(Date.prototype, 'toLocaleString').mockImplementation(function (
      this: Date,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions
    ) {
      return originalToLocaleString.call(this, 'en-US', options)
    })
    const originalToLocaleTimeString = Date.prototype.toLocaleTimeString

    vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(function (
      this: Date,
      locales?: Intl.LocalesArgument,
      options?: Intl.DateTimeFormatOptions
    ) {
      return originalToLocaleTimeString.call(this, 'en-US', options)
    })
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )

    // With UTC timezone, we can assert exact values
    // Date: January 15, 2025 10:00 AM UTC
    expect(screen.getByText('Test Event')).toBeInTheDocument()
    expect(screen.getByText(/Wednesday/i)).toBeInTheDocument()
    expect(screen.getByText(/January/i)).toBeInTheDocument()
    expect(screen.getByText(/15/)).toBeInTheDocument()

    // Check time is displayed in 24h format (no AM/PM)
    // Format: "Wednesday, January 15, 2025 at 10:00" and " – 10:00" are in separate elements
    expect(
      screen.getByText(/Wednesday, January 15, 2025 at 10:00/)
    ).toBeInTheDocument()
    expect(screen.getByText(/– 10:00/)).toBeInTheDocument()

    expect(screen.getByText('Calendar')).toBeInTheDocument()

    expect(screen.getByText('Projector Room')).toBeInTheDocument()
  })
  it('names the preview after the event, its only level-2 heading (#1787)', () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )

    expect(
      screen.getByRole('dialog', { name: 'Test Event' })
    ).toBeInTheDocument()
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Test Event')
  })
  it('calls onClose when Cancel clicked', () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )
    fireEvent.click(screen.getByTestId('CloseIcon'))

    expect(mockOnClose).toHaveBeenCalledWith({}, 'backdropClick')
  })
  it('Shows delete button only when calendar is own', () => {
    // Renders the other cal event
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="otherCal/cal"
        eventId="event1"
      />,
      preloadedState
    )
    const moreButton = screen.getByTestId('MoreVertIcon')
    if (moreButton) {
      expect(
        screen.queryByText('eventPreview.deleteEvent')
      ).not.toBeInTheDocument()
    }
    cleanup()
    // Renders the personal cal event
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )
    expect(
      screen.queryByLabelText('eventPreview.deleteEvent')
    ).toBeInTheDocument()
  })
  describe('deletion with undo', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      localStorage.clear()
    })
    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    const spyOnDeleteEvent = () =>
      vi.spyOn(eventThunks, 'deleteEvent').mockImplementation(payload => {
        return () => Promise.resolve(payload) as any
      })

    const renderAndDelete = (eventId: string, state = preloadedState) => {
      const view = renderWithProviders(
        <EventPreviewModal
          open={true}
          onClose={mockOnClose}
          calId="667037022b752d0026472254/cal1"
          eventId={eventId}
        />,
        state
      )
      fireEvent.click(screen.getByLabelText('eventPreview.deleteEvent'))
      return view
    }

    it('hides the event and only deletes it once the snackbar is gone', async () => {
      const spy = spyOnDeleteEvent()
      const cal = preloadedState.calendars.list['667037022b752d0026472254/cal1']
      const eventURL = '/calendars/667037022b752d0026472254/cal1/event1.ics'
      const { store } = renderAndDelete('event1', {
        ...preloadedState,
        calendars: {
          ...preloadedState.calendars,
          list: {
            ...preloadedState.calendars.list,
            [cal.id]: {
              ...cal,
              events: {
                ...cal.events,
                event1: { ...cal.events.event1, URL: eventURL }
              }
            }
          }
        }
      })

      expect(mockOnClose).toHaveBeenCalledWith({}, 'backdropClick')
      expect(store.getState().calendars.pendingDeletions).toHaveLength(1)
      expect(spy).not.toHaveBeenCalled()

      act(() => {
        vi.advanceTimersByTime(UNDO_DURATION)
      })

      await waitFor(() => expect(spy).toHaveBeenCalled())
      expect(spy.mock.calls[0][0]).toEqual({
        calId: '667037022b752d0026472254/cal1',
        eventId: 'event1',
        eventURL
      })
      await waitFor(() =>
        expect(store.getState().calendars.pendingDeletions).toHaveLength(0)
      )
      expect(
        store.getState().calendars.list['667037022b752d0026472254/cal1'].events
          .event1
      ).toBeUndefined()
    })

    it('tells the organiser that guests will receive a cancellation', () => {
      spyOnDeleteEvent()
      renderAndDelete('event1')

      expect(
        screen.getByText('event.deletedGuestsNotified(title=Test Event)')
      ).toBeInTheDocument()
    })

    it('just says the event is deleted when nobody else is invited', () => {
      spyOnDeleteEvent()
      renderAndDelete('event2')

      expect(
        screen.getByText('event.deleted(title=Test Event)')
      ).toBeInTheDocument()
    })

    it('names an event without a title as untitled', () => {
      spyOnDeleteEvent()
      const cal = preloadedState.calendars.list['667037022b752d0026472254/cal1']
      renderAndDelete('event2', {
        ...preloadedState,
        calendars: {
          ...preloadedState.calendars,
          list: {
            ...preloadedState.calendars.list,
            [cal.id]: {
              ...cal,
              events: {
                ...cal.events,
                event2: { ...cal.events.event2, title: '' }
              }
            }
          }
        }
      })

      expect(
        screen.getByText('event.deleted(title=event.untitled)')
      ).toBeInTheDocument()
    })

    it('sends nothing and shows the event again on undo', async () => {
      const spy = spyOnDeleteEvent()
      const { store } = renderAndDelete('event2')

      fireEvent.click(
        screen.getByRole('button', { name: 'actions.undo', hidden: true })
      )
      act(() => {
        vi.advanceTimersByTime(UNDO_DURATION)
      })

      expect(store.getState().calendars.pendingDeletions).toHaveLength(0)
      expect(spy).not.toHaveBeenCalled()
      expect(
        store.getState().calendars.list['667037022b752d0026472254/cal1'].events
          .event2
      ).toBeDefined()
    })

    it('offers an undo for each of several deletions', async () => {
      const spy = spyOnDeleteEvent()
      const { store, rerender } = renderAndDelete('event1')
      rerender(
        <EventPreviewModal
          open={true}
          onClose={mockOnClose}
          calId="667037022b752d0026472254/cal1"
          eventId="event2"
        />
      )
      fireEvent.click(screen.getByLabelText('eventPreview.deleteEvent'))

      expect(store.getState().calendars.pendingDeletions).toHaveLength(2)
      expect(spy).not.toHaveBeenCalled()

      // the latest one, event2, is undone: event1 alone gets deleted
      const undoButtons = screen.getAllByRole('button', {
        name: 'actions.undo',
        hidden: true
      })
      expect(undoButtons).toHaveLength(2)
      fireEvent.click(undoButtons[1])
      act(() => {
        vi.advanceTimersByTime(UNDO_DURATION)
      })

      await waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
      expect(spy.mock.calls[0][0]).toMatchObject({ eventId: 'event1' })
    })

    it('keeps the unsent deletion for the next start of the app', () => {
      spyOnDeleteEvent()
      renderAndDelete('event2')

      expect(
        JSON.parse(
          localStorage.getItem(
            'pendingEventDeletions:667037022b752d0026472254'
          ) ?? '[]'
        )
      ).toEqual([
        expect.objectContaining({
          event: expect.objectContaining({ uid: 'event2' })
        })
      ])
    })

    it('brings the event back when the deletion fails', async () => {
      vi.spyOn(EventDao, 'deleteEvent').mockRejectedValue(new Error('500'))
      const { store } = renderAndDelete('event2')

      act(() => {
        vi.advanceTimersByTime(UNDO_DURATION)
      })

      await waitFor(() =>
        expect(store.getState().calendars.error).toBe(
          'TRANSLATION:error.deleteEventFailed'
        )
      )
      expect(store.getState().calendars.pendingDeletions).toHaveLength(0)
      expect(
        store.getState().calendars.list['667037022b752d0026472254/cal1'].events
          .event2
      ).toBeDefined()
      expect(
        localStorage.getItem('pendingEventDeletions:667037022b752d0026472254')
      ).toBeNull()
    })
  })

  it('renders RSVP buttons when user is an attendee', () => {
    const rsvpStateIsOrga = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'test@test.com',
                    cn: 'Test User',
                    partstat: 'NEEDS-ACTION'
                  }),
                  new userAttendee({
                    cal_address: 'organizer@test.com',
                    cn: 'Test Organizer',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpStateIsOrga
    )

    expect(
      screen.getByText('eventPreview.attendingQuestion')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.ACCEPTED' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.TENTATIVE' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.DECLINED' })
    ).toBeInTheDocument()
  })
  it('renders RSVP buttons when user is owner even if isnt an attendee', () => {
    const rsvpStateIsOrga = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'organizer@test.com',
                    cn: 'Test Organizer',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpStateIsOrga
    )

    expect(
      screen.getByText('eventPreview.attendingQuestion')
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.ACCEPTED' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.TENTATIVE' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'eventPreview.DECLINED' })
    ).toBeInTheDocument()
  })

  it('exposes the current answer as the pressed one (#1714)', () => {
    const rsvpStateIsOrga = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'organizer@test.com',
                    cn: 'Test Organizer',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpStateIsOrga
    )

    expect(
      screen.getByRole('button', {
        name: 'eventPreview.ACCEPTED',
        pressed: true
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'eventPreview.TENTATIVE',
        pressed: false
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', {
        name: 'eventPreview.DECLINED',
        pressed: false
      })
    ).toBeInTheDocument()
  })

  it('handles RSVP Accept click', async () => {
    vi.spyOn(EventDao, 'fetchEventJCal').mockResolvedValue(storedEventJCal())
    const spy = vi.spyOn(EventDao, 'putEvent').mockResolvedValue({} as Response)

    const rsvpState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'test@test.com',
                    cn: 'Test User',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpState
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'eventPreview.ACCEPTED' })
    )

    await waitFor(() => {
      expect(spy).toHaveBeenCalled()
    })

    expect(sentPartstat(spy.mock.calls[0][1] as VCalComponent)).toBe('ACCEPTED')
  })

  it('handles RSVP Maybe click', async () => {
    vi.spyOn(EventDao, 'fetchEventJCal').mockResolvedValue(storedEventJCal())
    const spy = vi.spyOn(EventDao, 'putEvent').mockResolvedValue({} as Response)

    const rsvpState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'test@test.com',
                    cn: 'Test User',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpState
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'eventPreview.TENTATIVE' })
    )

    await waitFor(() => {
      expect(spy).toHaveBeenCalled()
    })

    expect(sentPartstat(spy.mock.calls[0][1] as VCalComponent)).toBe(
      'TENTATIVE'
    )
  })

  it('handles RSVP Decline click', async () => {
    vi.spyOn(EventDao, 'fetchEventJCal').mockResolvedValue(storedEventJCal())
    const spy = vi.spyOn(EventDao, 'putEvent').mockResolvedValue({} as Response)

    const rsvpState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              event1: {
                ...preloadedState.calendars.list[
                  '667037022b752d0026472254/cal1'
                ].events.event1,
                attendee: [
                  new userAttendee({
                    cal_address: 'test@test.com',
                    cn: 'Test User',
                    partstat: 'NEEDS-ACTION'
                  })
                ],
                organizer: {
                  cal_address: 'organizer@test.com'
                }
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      rsvpState
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'eventPreview.DECLINED' })
    )

    await waitFor(() => {
      expect(spy).toHaveBeenCalled()
    })

    expect(sentPartstat(spy.mock.calls[0][1] as VCalComponent)).toBe('DECLINED')
  })
  it('handles Edit click when is own but with no organizer', async () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event4"
      />,
      preloadedState
    )

    fireEvent.click(screen.getByTestId('EditIcon'))

    await waitFor(() => {
      expect(screen.getByText('event.updateEvent')).toBeInTheDocument()
    })
  })

  it('doesnt show edit button when is not own and with no organizer', async () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="otherCal/cal"
        eventId="event2"
      />,
      preloadedState
    )

    await waitFor(() => {
      expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
    })
  })
  it('handles Edit click', async () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )

    fireEvent.click(screen.getByTestId('EditIcon'))

    await waitFor(() => {
      expect(screen.getByText('event.updateEvent')).toBeInTheDocument()
    })
  })
  it('properly render message button when MAIL_SPA_URL is not null and event has attendees', () => {
    window.MAIL_SPA_URL = 'test'
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )
    fireEvent.click(screen.getByTestId('MoreVertIcon'))
    expect(screen.getByText('eventPreview.emailAttendees')).toBeInTheDocument()
  })
  it('doesnt render message button when MAIL_SPA_URL is not null and event has no attendees', () => {
    window.MAIL_SPA_URL = 'test'
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event2"
      />,
      preloadedState
    )
    expect(screen.queryByTestId('EmailIcon')).not.toBeInTheDocument()
  })
  it('doesnt render message button when MAIL_SPA_URL is null and event has attendees', () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )
    expect(screen.queryByTestId('EmailIcon')).not.toBeInTheDocument()
  })
  it('message button opens url with attendees as uri and title as subject', () => {
    window.MAIL_SPA_URL = 'test'
    const mockOpen = vi.fn()
    window.open = mockOpen

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )

    fireEvent.click(screen.getByTestId('MoreVertIcon'))
    const emailButton = screen.getByRole('menuitem', {
      name: 'eventPreview.emailAttendees'
    })
    expect(emailButton).toBeInTheDocument()

    fireEvent.click(emailButton)

    const expectedUrl = `test/mailto/?uri=mailto%3Ajohn%40test.com&subject=Test%20Event`

    expect(mockOpen).toHaveBeenCalledWith(
      expectedUrl,
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('message button closes the more menu', async () => {
    window.MAIL_SPA_URL = 'test'
    window.open = vi.fn()

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event1"
      />,
      preloadedState
    )

    fireEvent.click(screen.getByTestId('MoreVertIcon'))
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'eventPreview.emailAttendees' })
    )

    await waitFor(() => {
      expect(
        screen.queryByRole('menuitem', { name: 'eventPreview.emailAttendees' })
      ).not.toBeInTheDocument()
    })
  })

  it('message button encodes special characters in event title correctly', () => {
    window.MAIL_SPA_URL = 'test'
    const mockOpen = vi.fn()
    window.open = mockOpen

    const specialCharState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
            events: {
              ...preloadedState.calendars.list['667037022b752d0026472254/cal1']
                .events,
              eventWithSpecialChars: {
                uid: 'eventWithSpecialChars',
                title: 'Meeting & Discussion? #Important',
                calId: '667037022b752d0026472254/cal1',
                start: day.toISOString(),
                end: day.toISOString(),
                organizer: { cn: 'test', cal_address: 'test@test.com' },
                attendee: [
                  {
                    cn: 'test',
                    cal_address: 'test@test.com',
                    partstat: 'NEEDS-ACTION',
                    rsvp: 'TRUE',
                    role: 'REQ-PARTICIPANT',
                    cutype: 'INDIVIDUAL'
                  },
                  {
                    cn: 'John',
                    cal_address: 'john@test.com',
                    partstat: 'NEEDS-ACTION',
                    rsvp: 'TRUE',
                    role: 'REQ-PARTICIPANT',
                    cutype: 'INDIVIDUAL'
                  }
                ]
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="eventWithSpecialChars"
      />,
      specialCharState
    )

    fireEvent.click(screen.getByTestId('MoreVertIcon'))
    const emailButton = screen.getByRole('menuitem', {
      name: 'eventPreview.emailAttendees'
    })
    expect(emailButton).toBeInTheDocument()

    fireEvent.click(emailButton)

    const expectedUrl = `test/mailto/?uri=mailto%3Ajohn%40test.com&subject=Meeting%20%26%20Discussion%3F%20%23Important`

    expect(mockOpen).toHaveBeenCalledWith(
      expectedUrl,
      '_blank',
      'noopener,noreferrer'
    )
  })

  it('hides the message button when the user is the only participant', () => {
    window.MAIL_SPA_URL = 'test'
    const calendar =
      preloadedState.calendars.list['667037022b752d0026472254/cal1']
    const aloneState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          '667037022b752d0026472254/cal1': {
            ...calendar,
            events: {
              ...calendar.events,
              eventAlone: {
                uid: 'eventAlone',
                title: 'Focus time',
                calId: '667037022b752d0026472254/cal1',
                start: day.toISOString(),
                end: day.toISOString(),
                organizer: { cn: 'test', cal_address: 'test@test.com' },
                attendee: [
                  {
                    cn: 'test',
                    cal_address: 'test@test.com',
                    partstat: 'ACCEPTED',
                    rsvp: 'FALSE',
                    role: 'CHAIR',
                    cutype: 'INDIVIDUAL'
                  }
                ]
              }
            }
          }
        }
      }
    }

    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="eventAlone"
      />,
      aloneState
    )

    fireEvent.click(screen.getByTestId('MoreVertIcon'))
    expect(
      screen.queryByRole('menuitem', { name: 'eventPreview.emailAttendees' })
    ).toBe(null)
  })

  describe('Owner Email Permissions', () => {
    const today = new Date()
    const start = new Date(today)
    start.setHours(10, 0, 0, 0)
    const end = new Date(today)
    end.setHours(11, 0, 0, 0)

    beforeEach(() => {
      vi.clearAllMocks()
      const dispatch = vi.fn() as AppDispatch
      vi.spyOn(appHooks, 'useAppDispatch').mockReturnValue(dispatch)
    })

    const createPreloadedState = (
      userEmail: string,
      ownerEmails: string[],
      organizerEmail: string
    ) => ({
      user: {
        userData: {
          sub: 'test',
          email: userEmail,
          sid: 'mockSid',
          openpaasId: '667037022b752d0026472254'
        },
        tokens: {
          accessToken: 'token'
        }
      },
      calendars: {
        list: {
          '667037022b752d0026472254/cal1': {
            name: 'Calendar 1',
            id: '667037022b752d0026472254/cal1',
            color: '#FF0000',
            owner: { emails: ownerEmails },
            events: {
              event1: {
                uid: 'event1',
                calId: '667037022b752d0026472254/cal1',
                title: 'Test Event',
                start: start.toISOString(),
                end: end.toISOString(),
                partstat: 'ACCEPTED',
                organizer: {
                  cn: 'Organizer',
                  cal_address: organizerEmail
                },
                attendee: [
                  {
                    cn: 'Organizer',
                    partstat: 'ACCEPTED',
                    rsvp: 'TRUE',
                    role: 'REQ-PARTICIPANT',
                    cutype: 'INDIVIDUAL',
                    cal_address: organizerEmail
                  }
                ]
              }
            }
          }
        },
        pending: false
      }
    })

    it('should show edit button when user email matches organizer and is in ownerEmails', async () => {
      const preloadedState = createPreloadedState(
        'owner@test.com',
        ['owner@test.com'],
        'owner@test.com'
      )

      const mockOnClose = vi.fn()
      renderWithProviders(
        <EventPreviewModal
          eventId="event1"
          calId="667037022b752d0026472254/cal1"
          open={true}
          onClose={mockOnClose}
        />,
        preloadedState
      )

      await waitFor(() => {
        const editButton = screen.queryByTestId('EditIcon')
        expect(editButton).toBeInTheDocument()
      })
    })

    it('should NOT show edit button when user is organizer but not in owner of calendar', async () => {
      const preloadedState = createPreloadedState(
        'organizer@test.com',
        ['other@test.com'], // organizer not in list
        'organizer@test.com'
      )

      const mockOnClose = vi.fn()
      renderWithProviders(
        <EventPreviewModal
          eventId="event1"
          calId="667037022b752d0026472254/cal1"
          open={true}
          onClose={mockOnClose}
        />,
        preloadedState
      )

      await waitFor(() => {
        const editButton = screen.queryByTestId('EditIcon')
        expect(editButton).not.toBeInTheDocument()
      })
    })

    it('should NOT show edit button when user is in ownerEmails but not organizer', async () => {
      const preloadedState = createPreloadedState(
        'owner@test.com',
        ['owner@test.com'],
        'other@test.com' // different organizer
      )

      const mockOnClose = vi.fn()
      renderWithProviders(
        <EventPreviewModal
          eventId="event1"
          calId="667037022b752d0026472254/cal1"
          open={true}
          onClose={mockOnClose}
        />,
        preloadedState
      )

      await waitFor(() => {
        const editButton = screen.queryByTestId('EditIcon')
        expect(editButton).not.toBeInTheDocument()
      })
    })

    it('should handle calendars without ownerEmails property gracefully', async () => {
      const preloadedStateWithoutOwnerEmails = {
        user: {
          userData: {
            sub: 'test',
            email: 'test@test.com',
            sid: 'mockSid',
            openpaasId: '667037022b752d0026472254'
          },
          tokens: {
            accessToken: 'token'
          }
        },
        calendars: {
          list: {
            '667037022b752d0026472254/cal1': {
              name: 'Calendar 1',
              id: '667037022b752d0026472254/cal1',
              color: '#FF0000',
              owner: {},
              events: {
                event1: {
                  calId: '667037022b752d0026472254/cal1',
                  uid: 'event1',
                  title: 'Test Event',
                  start: start.toISOString(),
                  end: end.toISOString(),
                  organizer: {
                    cn: 'Test',
                    cal_address: 'test@test.com'
                  }
                }
              }
            }
          },
          pending: false
        }
      }

      const mockOnClose = vi.fn()
      expect(() => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event1"
            calId="667037022b752d0026472254/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          preloadedStateWithoutOwnerEmails
        )
      }).not.toThrow()
    })
  })
  it('renders correctly event data event with empty title', () => {
    renderWithProviders(
      <EventPreviewModal
        open={true}
        onClose={mockOnClose}
        calId="667037022b752d0026472254/cal1"
        eventId="event3"
      />,
      preloadedState
    )

    expect(screen.getByText('event.untitled')).toBeInTheDocument()

    expect(screen.getByText('Calendar')).toBeInTheDocument()
  })

  describe('Attendee Preview Display', () => {
    const mockOnClose = vi.fn()
    const day = new Date('2025-01-15T10:00:00.000Z')

    beforeEach(() => {
      vi.clearAllMocks()
      window.MAIL_SPA_URL = null
    })

    const createStateWithAttendees = (attendees: any[]) => ({
      user: {
        userData: {
          sub: 'test',
          email: 'test@test.com',
          sid: 'aiYbWZSk2g0F+LrQeD7Dg4QcUMR8R/zTZdZBiA7N6Ro',
          openpaasId: '667037022b752d0026472254'
        },
        organiserData: {
          cn: 'test',
          cal_address: 'test@test.com'
        }
      },
      calendars: {
        list: {
          '667037022b752d0026472254/cal1': {
            id: '667037022b752d0026472254/cal1',
            name: 'Calendar',
            color: '#FF0000',
            events: {
              event1: {
                uid: 'event1',
                title: 'Test Event',
                calId: '667037022b752d0026472254/cal1',
                start: day.toISOString(),
                end: day.toISOString(),
                organizer: {
                  cn: 'organizer',
                  cal_address: 'organizer@test.com'
                },
                attendee: attendees
              }
            },
            owner: { emails: ['test@test.com'] }
          }
        },
        pending: false
      }
    })

    describe('Guest count display', () => {
      it('displays correct guest count including organizer', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        // Should display "3 guests" (organizer + 2 guests)
        expect(screen.getByText(/3/)).toBeInTheDocument()
      })
    })

    describe('All attendees with single status', () => {
      it('displays only yes count when all attendees accepted', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText('eventPreview.yesCount(count=3)')
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.maybeCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.needActionCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.noCount\b/i)
        ).not.toBeInTheDocument()
      })

      it('displays only TENTATIVE count when all attendees tentative', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'TENTATIVE',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'TENTATIVE',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText('eventPreview.maybeCount(count=2)')
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.yesCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.needActionCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.noCount\b/i)
        ).not.toBeInTheDocument()
      })

      it('displays only no count when all attendees declined', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 3',
            cal_address: 'guest3@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText('eventPreview.noCount(count=4)')
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.yesCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.maybeCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.needActionCount/i)
        ).not.toBeInTheDocument()
      })

      it('displays only waiting count when all attendees need action', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText('eventPreview.needActionCount(smart_count=2)')
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.yesCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.maybeCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.noCount/i)
        ).not.toBeInTheDocument()
      })
    })

    describe('No display when count is 0', () => {
      it('does not display attendee preview when no attendees and no organizer', () => {
        const state = createStateWithAttendees([])
        delete state.calendars.list['667037022b752d0026472254/cal1'].events
          .event1.organizer

        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.queryByTestId('PeopleAltOutlinedIcon')
        ).not.toBeInTheDocument()
        expect(screen.queryByText(/guests/i)).not.toBeInTheDocument()
      })
    })

    describe('Regression tests: mixed statuses with correct counts', () => {
      it('displays all statuses when attendees have mixed responses', () => {
        const attendees = [
          {
            cn: 'organizer',
            cal_address: 'organizer@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'TENTATIVE',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 3',
            cal_address: 'guest3@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 4',
            cal_address: 'guest4@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText(/eventPreview.yesCount\(count\=2\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.maybeCount\(count\=1\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.needActionCount\(smart_count\=1\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.noCount\(count\=1\)/i)
        ).toBeInTheDocument()
      })

      it('displays correct counts with multiple yes and TENTATIVE', () => {
        const attendees = [
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 3',
            cal_address: 'guest3@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 4',
            cal_address: 'guest4@test.com',
            partstat: 'TENTATIVE',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 5',
            cal_address: 'guest5@test.com',
            partstat: 'TENTATIVE',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText(/eventPreview\.yesCount\(count\=3\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview\.maybeCount\(count\=2\)/i)
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.noCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.needActionCount/i)
        ).not.toBeInTheDocument()
      })

      it('displays correct counts with waiting and declined', () => {
        const attendees = [
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 3',
            cal_address: 'guest3@test.com',
            partstat: 'NEEDS-ACTION',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 4',
            cal_address: 'guest4@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText(/eventPreview.needActionCount\(smart_count\=3\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.noCount\(count\=1\)/i)
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.yesCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.maybeCount/i)
        ).not.toBeInTheDocument()
      })

      it('does not display status categories with zero count', () => {
        const attendees = [
          {
            cn: 'Guest 1',
            cal_address: 'guest1@test.com',
            partstat: 'ACCEPTED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          },
          {
            cn: 'Guest 2',
            cal_address: 'guest2@test.com',
            partstat: 'DECLINED',
            rsvp: 'TRUE',
            role: 'REQ-PARTICIPANT',
            cutype: 'INDIVIDUAL'
          }
        ]

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText(/eventPreview.yesCount\(count\=1\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.noCount\(count\=1\)/i)
        ).toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.maybeCount/i)
        ).not.toBeInTheDocument()
        expect(
          screen.queryByText(/eventPreview.needActionCount/i)
        ).not.toBeInTheDocument()
      })

      it('handles large number of attendees correctly', () => {
        const attendees = Array.from({ length: 15 }, (_, i) => ({
          cn: `Guest ${i}`,
          cal_address: `guest${i}@test.com`,
          partstat:
            i < 8
              ? 'ACCEPTED'
              : i < 11
                ? 'TENTATIVE'
                : i < 13
                  ? 'NEEDS-ACTION'
                  : 'DECLINED',
          rsvp: 'TRUE',
          role: 'REQ-PARTICIPANT',
          cutype: 'INDIVIDUAL'
        }))

        const state = createStateWithAttendees(attendees)
        renderWithProviders(
          <EventPreviewModal
            open={true}
            onClose={mockOnClose}
            calId="667037022b752d0026472254/cal1"
            eventId="event1"
          />,
          state
        )

        expect(
          screen.getByText(/eventPreview.yesCount\(count\=8\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.maybeCount\(count\=3\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.needActionCount\(smart_count\=2\)/i)
        ).toBeInTheDocument()
        expect(
          screen.getByText(/eventPreview.noCount\(count\=2\)/i)
        ).toBeInTheDocument()
      })
    })
  })

  describe('EventDisplayPreview - delegation', () => {
    const delegatedBaseEvent = {
      uid: 'event-1',
      calId: 'user2/cal1',
      title: 'Delegated Event',
      start: day.toISOString(),
      end: day.toISOString(),
      organizer: { cal_address: 'owner@example.com' },
      attendee: [
        { cal_address: 'owner@example.com', partstat: 'NEEDS-ACTION' }
      ],
      URL: '/calendars/user2/cal1/event-1.ics'
    }

    const makeDelegatedState = (
      eventOverrides = {},
      access: DelegationAccess = {
        write: true,
        freebusy: false,
        read: true,
        'write-properties': false,
        all: false
      }
    ) => ({
      ...preloadedState,
      calendars: {
        list: {
          'user2/cal1': {
            id: 'user2/cal1',
            name: 'Delegated Calendar',
            delegated: true,
            access,
            owner: {
              id: 'user2',
              firstname: 'Bob',
              lastname: 'Owner',
              emails: ['owner@example.com'],
              preferredEmail: 'owner@example.com'
            },
            color: { light: '#FF0000', dark: '#000' },
            events: {
              'event-1': { ...delegatedBaseEvent, ...eventOverrides }
            }
          }
        },
        templist: {},
        pending: false
      },
      user: {
        userData: {
          ...preloadedState.user.userData,
          email: 'alice@example.com',
          openpaasId: 'user1'
        }
      }
    })

    describe('edit button visibility', () => {
      it('shows edit button when calendar is write-delegated and owner is organizer', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState()
        )
        expect(
          screen.getByTestId('EditIcon').closest('button')
        ).toBeInTheDocument()
      })

      it('does not show edit button when delegated but owner is not organizer', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState({
            organizer: { cal_address: 'someone-else@example.com' }
          })
        )
        expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
      })

      it('does not show edit button when delegated with read-only access', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState(
            {},
            {
              write: false,
              freebusy: false,
              read: true,
              'write-properties': false,
              all: false
            }
          )
        )
        expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
      })

      it('shows edit button for an event without organizer of a write-delegated calendar', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState({ organizer: undefined, attendee: [] })
        )
        expect(
          screen.getByTestId('EditIcon').closest('button')
        ).toBeInTheDocument()
      })

      it('does not show edit button for an event without organizer when delegated read-only', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState(
            { organizer: undefined, attendee: [] },
            {
              write: false,
              freebusy: false,
              read: true,
              'write-properties': false,
              all: false
            }
          )
        )
        expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
      })

      it.each(['PRIVATE', 'CONFIDENTIAL'])(
        'does not offer to edit a masked %s event of a write-delegated calendar',
        classification => {
          renderWithProviders(
            <EventPreviewModal
              eventId="event-1"
              calId="user2/cal1"
              open={true}
              onClose={mockOnClose}
            />,
            makeDelegatedState({ title: 'Busy', class: classification })
          )
          expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
        }
      )
    })

    describe('edit in organizer calendar shortcut', () => {
      it('names the delegated default calendar as the sidebar does rather than "#default"', () => {
        const delegatedState = makeDelegatedState()
        const delegatedCalendar = delegatedState.calendars.list['user2/cal1']
        const ownCopy = {
          ...delegatedBaseEvent,
          calId: 'user1/cal1',
          attendee: [
            ...delegatedBaseEvent.attendee,
            { cal_address: 'alice@example.com', partstat: 'NEEDS-ACTION' }
          ],
          URL: '/calendars/user1/cal1/event-1.ics'
        }
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user1/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          {
            ...delegatedState,
            calendars: {
              ...delegatedState.calendars,
              list: {
                'user1/cal1': {
                  id: 'user1/cal1',
                  name: '#default',
                  owner: { emails: ['alice@example.com'] },
                  color: { light: '#00FF00', dark: '#000' },
                  events: { 'event-1': ownCopy }
                },
                'user2/cal1': { ...delegatedCalendar, name: '#default' }
              }
            }
          }
        )

        expect(
          screen.getByLabelText(
            'eventPreview.editInOrganizerCalendar(calendarName=calendar.defaultCalendarName(name=Bob Owner))'
          )
        ).toBeInTheDocument()
      })
    })

    describe('delete menu item visibility', () => {
      it('does not show delete option on a masked private event of a write-delegated calendar', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState({ title: 'Busy', class: 'PRIVATE' })
        )
        expect(
          screen.queryByLabelText('eventPreview.deleteEvent')
        ).not.toBeInTheDocument()
      })

      it('shows delete option when calendar is write-delegated', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState()
        )
        expect(
          screen.getByLabelText('eventPreview.deleteEvent')
        ).toBeInTheDocument()
      })

      it('does not show delete option when delegated with read-only access', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState(
            {},
            {
              write: false,
              freebusy: false,
              read: true,
              'write-properties': false,
              all: false
            }
          )
        )
        fireEvent.click(screen.getByTestId('MoreVertIcon'))
        expect(
          screen.queryByText('eventPreview.deleteEvent')
        ).not.toBeInTheDocument()
      })
    })

    describe('calendar move', () => {
      const clickCalendarRow = (): void => {
        const calendarNames = screen.getAllByText('Delegated Calendar')
        fireEvent.click(calendarNames[calendarNames.length - 1])
      }

      it('offers to move the event when the owner is organizer', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState()
        )
        clickCalendarRow()
        expect(
          screen.getByRole('listbox', { name: 'event.form.calendar' })
        ).toBeInTheDocument()
      })

      it('does not offer to move the event when the owner is not organizer', () => {
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          makeDelegatedState({
            organizer: { cal_address: 'someone-else@example.com' }
          })
        )
        clickCalendarRow()
        expect(
          screen.queryByLabelText('event.form.calendar')
        ).not.toBeInTheDocument()
      })

      it('does not offer to move a booking out of an administered resource calendar', () => {
        const state = makeDelegatedState({
          organizer: { cal_address: 'someone-else@example.com' }
        })
        const resourceCalendar = state.calendars.list['user2/cal1']
        renderWithProviders(
          <EventPreviewModal
            eventId="event-1"
            calId="user2/cal1"
            open={true}
            onClose={mockOnClose}
          />,
          {
            ...state,
            calendars: {
              ...state.calendars,
              list: {
                'user2/cal1': {
                  ...resourceCalendar,
                  owner: {
                    ...resourceCalendar.owner,
                    resource: true,
                    administrators: [
                      { _id: 'user1', id: 'user1', objectType: 'user' }
                    ]
                  }
                }
              }
            }
          }
        )
        clickCalendarRow()
        expect(
          screen.queryByLabelText('event.form.calendar')
        ).not.toBeInTheDocument()
      })
    })
  })

  describe('EventDisplayPreview - team calendar members', () => {
    const makeTeamState = (memberAccess: AccessRight) => ({
      ...preloadedState,
      calendars: {
        list: {
          'team1/cal1': {
            id: 'team1/cal1',
            name: 'Team A',
            delegated: false,
            owner: {
              id: 'team1',
              firstname: '',
              lastname: 'Team A',
              teamCalendar: true,
              emails: ['alice@example.com', 'bob@example.com']
            },
            invite: [
              {
                href: 'mailto:alice@example.com',
                principal: 'principals/users/alice',
                access: 5,
                inviteStatus: 2
              },
              {
                href: 'mailto:bob@example.com',
                principal: 'principals/users/bob',
                access: memberAccess,
                inviteStatus: 2
              }
            ],
            color: { light: '#FF0000', dark: '#000' },
            events: {
              'event-1': {
                uid: 'event-1',
                calId: 'team1/cal1',
                title: 'Team two',
                start: day.toISOString(),
                end: day.toISOString(),
                organizer: { cal_address: 'alice@example.com' },
                URL: '/calendars/team1/cal1/event-1.ics'
              }
            }
          }
        },
        templist: {},
        pending: false
      },
      user: {
        userData: {
          ...preloadedState.user.userData,
          email: 'bob@example.com',
          openpaasId: 'bob'
        }
      }
    })

    const renderTeamPreview = (memberAccess: AccessRight): void => {
      renderWithProviders(
        <EventPreviewModal
          eventId="event-1"
          calId="team1/cal1"
          open={true}
          onClose={mockOnClose}
        />,
        makeTeamState(memberAccess)
      )
    }

    it('offers neither edit nor delete to a read-only member', () => {
      renderTeamPreview(2)

      expect(screen.queryByTestId('EditIcon')).not.toBeInTheDocument()
      expect(
        screen.queryByLabelText('eventPreview.deleteEvent')
      ).not.toBeInTheDocument()
    })

    it.each([3, 5] as AccessRight[])(
      'offers edit and delete to a member with the %s access',
      memberAccess => {
        renderTeamPreview(memberAccess)

        expect(screen.getByTestId('EditIcon')).toBeInTheDocument()
        expect(
          screen.getByLabelText('eventPreview.deleteEvent')
        ).toBeInTheDocument()
      }
    )

    it('shows the team of the calendar as organizer and keeps the event organizer visible', () => {
      renderTeamPreview(2)

      fireEvent.click(screen.getByText('eventPreview.showMore'))

      expect(screen.getByTestId('GroupsIcon')).toBeInTheDocument()
      expect(
        screen.getByText(
          'event.teamOrganizerWithName(organizerName=alice@example.com)'
        )
      ).toBeInTheDocument()
    })

    it('shows an external organizer as such, not as the team', () => {
      const state = makeTeamState(2)
      const teamCalendar = state.calendars.list['team1/cal1']
      renderWithProviders(
        <EventPreviewModal
          eventId="event-1"
          calId="team1/cal1"
          open={true}
          onClose={mockOnClose}
        />,
        {
          ...state,
          calendars: {
            ...state.calendars,
            list: {
              'team1/cal1': {
                ...teamCalendar,
                events: {
                  'event-1': {
                    ...teamCalendar.events['event-1'],
                    organizer: {
                      cn: 'John',
                      cal_address: 'john@external.com'
                    }
                  }
                }
              }
            }
          }
        }
      )

      fireEvent.click(screen.getByText('eventPreview.showMore'))

      expect(screen.queryByTestId('GroupsIcon')).not.toBeInTheDocument()
      expect(
        screen.queryByText(/event\.teamOrganizerWithName/)
      ).not.toBeInTheDocument()
      expect(screen.queryByText('event.teamOrganizer')).not.toBeInTheDocument()
      expect(screen.getByText('event.organizer')).toBeInTheDocument()
      expect(screen.getAllByText('John').length).toBeGreaterThan(0)
    })
  })

  describe('EventDisplayPreview - X-OPENPAAS-TEAM-CALENDAR-ID', () => {
    it('ignores it on an invitation opened in a personal calendar', () => {
      const calendarId = '667037022b752d0026472254/cal1'
      const personalCalendar = preloadedState.calendars.list[calendarId]
      const invitation = {
        ...personalCalendar.events.event1,
        organizer: { cn: 'Mallory', cal_address: 'mallory@example.com' },
        passthroughProps: [
          ['x-openpaas-team-calendar-id', {}, 'text', 'some-team-id']
        ]
      }

      renderWithProviders(
        <EventPreviewModal
          open={true}
          onClose={mockOnClose}
          calId={calendarId}
          eventId="event1"
        />,
        {
          ...preloadedState,
          calendars: {
            ...preloadedState.calendars,
            list: {
              ...preloadedState.calendars.list,
              [calendarId]: {
                ...personalCalendar,
                events: { event1: invitation }
              }
            }
          }
        }
      )

      fireEvent.click(screen.getByText('eventPreview.showMore'))

      expect(screen.queryByTestId('GroupsIcon')).not.toBeInTheDocument()
      expect(
        screen.queryByText(/event\.teamOrganizerWithName/)
      ).not.toBeInTheDocument()
      expect(screen.getAllByText('Mallory').length).toBeGreaterThan(0)
    })
  })

  describe('BUGFIX', () => {
    it('doesnt render anything next to date of all day preview', () => {
      const allDayState = {
        ...preloadedState,
        calendars: {
          ...preloadedState.calendars,
          list: {
            ...preloadedState.calendars.list,
            '667037022b752d0026472254/cal1': {
              ...preloadedState.calendars.list['667037022b752d0026472254/cal1'],
              events: {
                event1: {
                  ...preloadedState.calendars.list[
                    '667037022b752d0026472254/cal1'
                  ].events.event1,
                  allday: true // <-- the fix condition
                }
              }
            }
          }
        }
      }

      renderWithProviders(
        <EventPreviewModal
          open={true}
          onClose={mockOnClose}
          calId="667037022b752d0026472254/cal1"
          eventId="event1"
        />,
        allDayState
      )
      const dateElement =
        screen.getByText(/January/i).closest('p') ??
        screen.getByText(/January/i)

      expect(dateElement).toBeInTheDocument()
      console.log(dateElement.textContent)

      const text = dateElement.textContent?.trim() ?? ''

      expect(text).toMatch(/\d{4}$/)
    })
  })
})

describe('Helper functions', () => {
  it('stringToColor generates consistent color', () => {
    expect(stringToColor('Alice')).toMatch(/^#[0-9a-f]{6}$/)
    expect(stringToColor('Alice')).toBe(stringToColor('Alice'))
  })

  it('stringAvatar returns correct props', () => {
    const result = stringAvatar('Alice')
    expect(result.children).toBe('A')
    expect(result.color).toBeDefined()
    expect(typeof result.color).toBe('string')
  })

  it('stringAvatar returns 2-letter initials for full name', () => {
    const result = stringAvatar('John Doe')
    expect(result.children).toBe('JD')
    expect(result.color).toBeDefined()
    expect(typeof result.color).toBe('string')
  })

  it('stringAvatar handles single word names', () => {
    const result = stringAvatar('Alice')
    expect(result.children).toBe('A')
    expect(result.color).toBeDefined()
  })

  it('stringAvatar handles email addresses', () => {
    const result = stringAvatar('test@example.com')
    expect(result.children).toBe('T')
    expect(result.color).toBeDefined()
  })

  it('InfoRow renders text and link if url is valid', () => {
    renderWithProviders(
      <InfoRow
        icon={<span>ico</span>}
        text="Meeting"
        data="https://example.com"
      />
    )
    expect(screen.getByText('Meeting').closest('a')).toHaveAttribute(
      'href',
      'https://example.com'
    )
  })
})
