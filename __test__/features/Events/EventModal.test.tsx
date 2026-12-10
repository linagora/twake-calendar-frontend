import type { Mock } from 'vitest'
import * as calDAO from '@common/features/Calendars/CalendarDAO'
import * as eventThunks from '@common/features/Calendars/CalendarSlice'
import EventPopover from '@common/features/Events/EventModal'
import { userAttendee } from '@common/features/User/models/attendee'
import { api } from '@common/utils/apiUtils'
import { DateSelectInfo } from '@fullcalendar/react'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../../utils/Renderwithproviders'

vi.mock('@common/utils/apiUtils')

describe('EventPopover', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T00:00:00.000Z'))
  })

  afterAll(() => {
    vi.useRealTimers()
  })

  const mockOnClose = vi.fn()
  const mockSetSelectedRange = vi.fn()
  const mockCalendarRef = { current: { select: vi.fn() } } as any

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
          name: 'Calendar 1',
          color: '#FF0000',
          owner: { emails: ['test@test.com'] }
        },
        '667037022b752d0026472254/cal2': {
          id: '667037022b752d0026472254/cal2',
          name: 'Calendar 2',
          color: '#00FF00'
        }
      },
      pending: false
    }
  }

  const mockUsers = [
    {
      id: 'john@example.com',
      objectType: 'user',
      emailAddresses: [
        {
          value: 'john@example.com',
          type: 'default'
        }
      ],
      names: [
        {
          displayName: 'John Doe',
          type: 'default'
        }
      ]
    },
    {
      id: 'jane@example.com',
      objectType: 'user',
      emailAddresses: [
        {
          value: 'jane@example.com',
          type: 'default'
        }
      ],
      names: [
        {
          displayName: 'Jane Smith',
          type: 'default'
        }
      ]
    },
    {
      id: 'room1@example.com',
      objectType: 'resource',
      emailAddresses: [
        {
          value: 'room1@example.com',
          type: 'default'
        }
      ],
      names: [
        {
          displayName: 'Room 1',
          type: 'default'
        }
      ]
    }
  ]
  ;(api.post as Mock).mockReturnValue({
    json: vi.fn().mockResolvedValue(mockUsers)
  })

  const defaultSelectedRange = {
    startStr: '2025-07-18T09:00',
    endStr: '2025-07-18T10:00',
    start: new Date('2025-07-18T09:00'),
    end: new Date('2025-07-18T10:00'),
    allDay: false,
    resource: undefined
  } as unknown as DateSelectInfo

  const renderPopover = (
    selectedRange = defaultSelectedRange,
    state = preloadedState
  ) => {
    renderWithProviders(
      <EventPopover
        open={true}
        onClose={mockOnClose}
        selectedRange={selectedRange}
        setSelectedRange={mockSetSelectedRange}
        calendarRef={mockCalendarRef}
      />,
      state
    )
  }

  it('renders correctly with inputs and calendar options', () => {
    renderPopover()

    // Check dialog title
    expect(screen.getByText('event.createEvent')).toBeInTheDocument()

    // Check inputs exist by their roles
    const titleInput = screen.getByRole('textbox', { name: /title/i })
    expect(titleInput).toBeInTheDocument()

    // Description input is only visible after clicking "Add description" button
    const addDescriptionButton = screen.getByRole('button', {
      name: 'event.form.addDescription'
    })
    expect(addDescriptionButton).toBeInTheDocument()

    // In normal mode calendar is a SectionPreviewRow (button), not combobox
    expect(
      screen.getByRole('button', { name: 'Calendar 1' })
    ).toBeInTheDocument()

    // Check button
    expect(
      screen.getByRole('button', { name: 'common.moreOptions' })
    ).toBeInTheDocument()

    // Extended mode
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))

    // Back button appears
    expect(screen.getByLabelText('eventPreview.showLess')).toBeInTheDocument()

    // Extended labels appear
    expect(screen.getAllByText('event.form.repeat')).toHaveLength(1)
    expect(screen.getAllByText('event.form.notification')).toHaveLength(1)
    expect(screen.getAllByText('event.form.visibleTo')).toHaveLength(1)
    expect(screen.getAllByText('event.form.showMeAs')).toHaveLength(1)
  })

  it('gives the notification and show me as selects an accessible name', () => {
    renderPopover()
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))

    expect(
      screen.getByRole('combobox', { name: 'event.form.notification' })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('combobox', { name: 'event.form.showMeAs' })
    ).toBeInTheDocument()
  })

  it('hides visibleTo field when the domain disables the visibility setting', () => {
    renderPopover(defaultSelectedRange, {
      ...preloadedState,
      user: {
        ...preloadedState.user,
        domainSettings: {
          resourceSearchEnabled: true,
          calendarPublicVisibilitySettingEnabled: false,
          defaultCalendarPublicVisibility: 'private'
        }
      }
    })
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))
    expect(screen.queryByText('event.form.visibleTo')).not.toBeInTheDocument()
  })

  it('shows visibleTo field when the domain enables the visibility setting', () => {
    renderPopover()
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))
    expect(screen.getByText('event.form.visibleTo')).toBeInTheDocument()
  })

  it('fills start from selectedRange', () => {
    renderPopover({
      startStr: '2026-07-20T10:00',
      endStr: '2026-07-20T12:00',
      start: new Date('2026-07-20T10:00'),
      end: new Date('2026-07-20T12:00'),
      allDay: false
    } as unknown as DateSelectInfo)

    // Expand to show date/time inputs (normal mode shows DateTimeSummary)
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))
    expect(screen.getByTestId('start-date-input')).toBeInTheDocument()
    expect(screen.getByTestId('start-time-input')).toBeInTheDocument()
  })

  it('updates inputs on change', () => {
    renderPopover()

    fireEvent.change(screen.getByLabelText('event.form.title'), {
      target: { value: 'My Event' }
    })
    expect(screen.getByLabelText('event.form.title')).toHaveValue('My Event')

    // Click "Add description" button first
    fireEvent.click(
      screen.getByRole('button', { name: 'event.form.addDescription' })
    )

    fireEvent.change(screen.getByLabelText('event.form.description'), {
      target: { value: 'Event Description' }
    })
    expect(screen.getByLabelText('event.form.description')).toHaveValue(
      'Event Description'
    )

    // Expand location section (normal mode shows SectionPreviewRow)
    fireEvent.click(
      screen.getByRole('button', { name: 'event.form.locationPlaceholder' })
    )
    fireEvent.change(screen.getByLabelText('event.form.location'), {
      target: { value: 'Conference Room' }
    })
    expect(screen.getByLabelText('event.form.location')).toHaveValue(
      'Conference Room'
    )
  })

  it('changes selected calendar', async () => {
    renderPopover()

    // Expand to show calendar combobox (normal mode shows SectionPreviewRow)
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))
    const select = screen.getByLabelText('event.form.calendar')
    fireEvent.mouseDown(select) // Open menu

    const option = await screen.findByText('Calendar 2')
    fireEvent.click(option)

    const calendarSelect = screen.getByRole('combobox', { name: /Calendar/i })
    expect(calendarSelect).toHaveTextContent('Calendar 2')
  })

  it('updates organizer to calendar owner when changing to a delegated calendar', async () => {
    const customState = {
      ...preloadedState,
      calendars: {
        ...preloadedState.calendars,
        list: {
          ...preloadedState.calendars.list,
          'otherUser/cal3': {
            id: 'otherUser/cal3',
            name: 'Calendar 3',
            color: '#0000FF',
            delegated: true,
            access: { write: true },
            link: 'https://example.com/calendar.json',
            owner: {
              emails: ['owner@example.com'],
              firstname: 'Owner',
              lastname: 'User'
            }
          }
        }
      }
    }

    renderPopover(defaultSelectedRange, customState)

    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))
    const select = screen.getByLabelText('event.form.calendar')
    fireEvent.mouseDown(select)

    const option = await screen.findByText('Calendar 3')
    fireEvent.click(option)

    const spy = vi
      .spyOn(eventThunks, 'putEvent')
      .mockImplementation(payload => {
        const promise = Promise.resolve(payload)
        ;(promise as any).unwrap = () => promise
        return () => promise as any
      })

    fireEvent.click(screen.getByRole('button', { name: 'actions.save' }))

    await waitFor(() => {
      expect(spy).toHaveBeenCalled()
    })

    const receivedPayload = spy.mock.calls[0][0]

    expect(receivedPayload.newEvent.organizer).toEqual({
      cn: 'Owner User',
      cal_address: 'owner@example.com'
    })
  })

  it('adds a attendee', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    try {
      vi.spyOn(calDAO, 'fetchCalendars').mockResolvedValue({ json: vi.fn() })
      renderPopover()
      fireEvent.change(screen.getByLabelText('event.form.title'), {
        target: { value: 'newEvent' }
      })
      const select = screen.getByLabelText('peopleSearch.label')

      act(() => {
        select.focus()
        fireEvent.mouseDown(select)
      })
      await user.type(select, 'john')
      await act(async () => {
        vi.advanceTimersByTime(400)
      })
      await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))

      await waitFor(() => {
        expect(screen.getByText('John Doe')).toBeInTheDocument()
      })
      await act(async () => {
        await user.click(screen.getByText('John Doe'))
      })

      const spy = vi
        .spyOn(eventThunks, 'putEvent')
        .mockImplementation(payload => {
          const promise = Promise.resolve(payload)
          ;(promise as any).unwrap = () => promise
          return () => promise as any
        })

      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }))

      await waitFor(() => {
        expect(spy).toHaveBeenCalled()
      })

      const receivedPayload = spy.mock.calls[0][0]

      expect(receivedPayload.cal).toEqual(
        preloadedState.calendars.list['667037022b752d0026472254/cal1']
      )

      expect(receivedPayload.newEvent.attendee).toHaveLength(2)
      expect(receivedPayload.newEvent.attendee).toStrictEqual([
        new userAttendee({
          cn: 'test',
          cal_address: 'test@test.com',
          partstat: 'ACCEPTED',
          rsvp: 'FALSE',
          role: 'CHAIR',
          cutype: 'INDIVIDUAL'
        }),
        new userAttendee({
          cn: 'John Doe',
          cal_address: 'john@example.com',
          partstat: 'NEEDS-ACTION',
          rsvp: 'FALSE',
          role: 'REQ-PARTICIPANT',
          cutype: 'INDIVIDUAL',
          openpaasId: 'john@example.com'
        })
      ])
      // No alarm was set in the form, so alarms should be empty
      expect(receivedPayload.newEvent.alarms?.hasAlarms()).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds a resource', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    try {
      renderPopover()
      fireEvent.change(screen.getByLabelText('event.form.title'), {
        target: { value: 'newEventWithResource' }
      })

      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const resourceCombobox = screen.getByPlaceholderText(
        'resourceSearch.placeholder'
      )

      act(() => {
        resourceCombobox.focus()
        fireEvent.mouseDown(resourceCombobox)
      })
      await user.type(resourceCombobox, 'room')

      await act(async () => {
        vi.advanceTimersByTime(400)
      })

      await waitFor(() => {
        expect(screen.getByText('Room 1')).toBeInTheDocument()
      })

      await user.click(screen.getByText('Room 1'))

      const spy = vi
        .spyOn(eventThunks, 'putEvent')
        .mockImplementation(payload => {
          const promise = Promise.resolve(payload)
          ;(promise as any).unwrap = () => promise
          return () => promise as any
        })

      fireEvent.click(screen.getByRole('button', { name: 'actions.save' }))

      await waitFor(() => {
        expect(spy).toHaveBeenCalled()
      })

      const receivedPayload = spy.mock.calls[0][0]

      expect(receivedPayload.newEvent.attendee).toHaveLength(2) // Organizer + 1 resource
      expect(receivedPayload.newEvent.attendee[1]).toStrictEqual(
        new userAttendee({
          cn: 'Room 1',
          cal_address: 'room1@example.com',
          partstat: 'NEEDS-ACTION',
          rsvp: 'TRUE',
          role: 'REQ-PARTICIPANT',
          cutype: 'RESOURCE'
        })
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it.each(['button', 'title Enter', 'Ctrl+Enter', 'Cmd+Enter'])(
    'dispatches putEvent and calls onClose with %s',
    async method => {
      renderPopover()
      const newEvent = {
        title: 'Meeting',
        allday: false,
        uid: '6045c603-11ab-43c5-bc30-0641420bb3a8',
        description: 'Discuss project',
        location: 'Zoom',
        organizer: { cn: 'test', cal_address: 'test@test.com' },
        timezone: 'Europe/Paris',
        transp: 'TRANSPARENT'
      }

      // Fill inputs
      fireEvent.change(screen.getByLabelText('event.form.title'), {
        target: { value: newEvent.title }
      })
      // Click "Add description" button first
      fireEvent.click(
        screen.getByRole('button', { name: 'event.form.addDescription' })
      )
      fireEvent.change(screen.getByLabelText('event.form.description'), {
        target: { value: newEvent.description }
      })
      fireEvent.click(
        screen.getByRole('button', { name: 'event.form.locationPlaceholder' })
      )
      fireEvent.change(screen.getByLabelText('event.form.location'), {
        target: { value: newEvent.location }
      })
      const spy = vi
        .spyOn(eventThunks, 'putEvent')
        .mockImplementation(payload => {
          const promise = Promise.resolve(payload)
          ;(promise as any).unwrap = () => promise
          return () => promise as any
        })

      if (method === 'button') {
        fireEvent.click(screen.getByRole('button', { name: 'actions.save' }))
      } else if (method === 'title Enter') {
        fireEvent.keyDown(screen.getByLabelText('event.form.title'), {
          key: 'Enter'
        })
      } else {
        fireEvent.click(
          screen.getByRole('button', { name: 'common.moreOptions' })
        )
        fireEvent.keyDown(screen.getByLabelText('event.form.description'), {
          key: 'Enter',
          ctrlKey: method === 'Ctrl+Enter',
          metaKey: method === 'Cmd+Enter'
        })
      }

      await waitFor(() => {
        expect(spy).toHaveBeenCalled()
      })

      const receivedPayload = spy.mock.calls[0][0]

      expect(receivedPayload.cal).toEqual(
        preloadedState.calendars.list['667037022b752d0026472254/cal1']
      )

      expect(receivedPayload.newEvent.title).toBe(newEvent.title)
      expect(receivedPayload.newEvent.description).toBe(newEvent.description)
      expect(receivedPayload.newEvent.location).toBe(newEvent.location)
      expect(receivedPayload.newEvent.organizer).toEqual(newEvent.organizer)
      expect(receivedPayload.newEvent.color).toEqual(
        preloadedState.calendars.list['667037022b752d0026472254/cal1'].color
      )

      // onClose should be called
      expect(mockOnClose).toHaveBeenCalledWith(true)
    }
  )

  it('calls onClose with refresh = false when Cancel clicked', () => {
    renderPopover()

    // Cancel button only appears in expanded mode
    fireEvent.click(screen.getByRole('button', { name: 'common.moreOptions' }))

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }))

    expect(mockOnClose).toHaveBeenCalledWith(false)
  })

  it('BUGFIX: Prefill Calendar field', async () => {
    renderPopover()
    // In normal mode calendar is a SectionPreviewRow (button) with calendar name
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Calendar 1' })
      ).toHaveTextContent('Calendar 1')
    )
  })

  describe('EventModal - Drag and Drop Scenarios', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2025-01-01T00:00:00.000Z'))
    })

    afterAll(() => {
      vi.useRealTimers()
    })
    // Test 2.1: Drag from allday slot (single day)
    it('sets allday=true when drag from allday slot (single day)', async () => {
      const selectedRange = {
        startStr: '2025-07-18',
        endStr: '2025-07-19',
        start: new Date('2025-07-18'),
        end: new Date('2025-07-19'),
        allDay: true
      } as unknown as DateSelectInfo

      renderPopover(selectedRange)
      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const allDayCheckbox = screen.getByLabelText('event.form.allDay')
      await waitFor(() => {
        expect(allDayCheckbox).toBeChecked()
      })
    })

    // Test 2.2: Drag from allday slot (multiple days)
    it('sets allday=true and shows 2 date fields when drag from allday slot (multiple days)', async () => {
      const selectedRange = {
        startStr: '2025-07-18',
        endStr: '2025-07-21',
        start: new Date('2025-07-18'),
        end: new Date('2025-07-21'),
        allDay: true
      } as unknown as DateSelectInfo

      renderPopover(selectedRange)
      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const allDayCheckbox = screen.getByLabelText('event.form.allDay')
      await waitFor(() => {
        expect(allDayCheckbox).toBeChecked()
      })

      // Verify only date fields are shown
      await waitFor(() => {
        expect(screen.getByTestId('start-date-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-date-input')).toBeInTheDocument()
        expect(screen.queryByTestId('start-time-input')).not.toBeInTheDocument()
        expect(screen.queryByTestId('end-time-input')).not.toBeInTheDocument()
      })
    })

    // Test 2.3: Drag from week view (single day)
    it('keeps allday=false when drag from week view (single day)', async () => {
      const selectedRange = {
        startStr: '2025-07-18T09:00',
        endStr: '2025-07-18T10:00',
        start: new Date('2025-07-18T09:00'),
        end: new Date('2025-07-18T10:00'),
        allDay: false
      } as unknown as DateSelectInfo

      renderPopover(selectedRange)
      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const allDayCheckbox = screen.getByLabelText('event.form.allDay')
      await waitFor(() => {
        expect(allDayCheckbox).not.toBeChecked()
      })

      // Verify time fields are shown
      await waitFor(() => {
        expect(screen.getByTestId('start-time-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-time-input')).toBeInTheDocument()
      })
    })

    // Test 2.4: Drag from week view (multiple days) - CRITICAL TEST
    it('keeps allday=false and shows 4 fields when drag from week view (multiple days)', async () => {
      const selectedRange = {
        startStr: '2025-07-18T09:00',
        endStr: '2025-07-20T10:00',
        start: new Date('2025-07-18T09:00'),
        end: new Date('2025-07-20T10:00'),
        allDay: false
      } as unknown as DateSelectInfo

      renderPopover(selectedRange)
      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const allDayCheckbox = screen.getByLabelText('event.form.allDay')
      await waitFor(() => {
        expect(allDayCheckbox).not.toBeChecked() // CRITICAL: should NOT be checked
      })

      // Verify all 4 fields are shown
      await waitFor(() => {
        expect(screen.getByTestId('start-date-input')).toBeInTheDocument()
        expect(screen.getByTestId('start-time-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-date-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-time-input')).toBeInTheDocument()
      })
    })

    // Test 2.5: Drag from week view (multiple days) - fallback path
    it('handles drag from week view (multiple days) with Date objects only', async () => {
      const selectedRange = {
        start: new Date('2025-07-18T09:00'),
        end: new Date('2025-07-20T10:00'),
        allDay: false
      } as unknown as DateSelectInfo

      renderPopover(selectedRange)
      fireEvent.click(
        screen.getByRole('button', { name: 'common.moreOptions' })
      )

      const allDayCheckbox = screen.getByLabelText('event.form.allDay')
      await waitFor(() => {
        expect(allDayCheckbox).not.toBeChecked()
      })

      // Verify all 4 fields are shown
      await waitFor(() => {
        expect(screen.getByTestId('start-date-input')).toBeInTheDocument()
        expect(screen.getByTestId('start-time-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-date-input')).toBeInTheDocument()
        expect(screen.getByTestId('end-time-input')).toBeInTheDocument()
      })
    })
  })
})
