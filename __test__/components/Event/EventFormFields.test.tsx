import EventPopover from '@common/features/Events/EventModal'
import { DateSelectInfo } from '@fullcalendar/react'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

describe('EventPopover', () => {
  beforeEach(() => {
    sessionStorage.clear()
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
          color: '#FF0000'
        }
      },
      pending: false
    }
  }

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
    state: object = preloadedState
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

  it('hides resources when the domain disables resource search', async () => {
    renderPopover(defaultSelectedRange, {
      ...preloadedState,
      user: {
        ...preloadedState.user,
        domainSettings: {
          resourceSearchEnabled: false,
          calendarPublicVisibilitySettingEnabled: true,
          defaultCalendarPublicVisibility: 'private'
        }
      }
    })
    fireEvent.click(
      screen.getByRole('button', {
        name: 'common.moreOptions'
      })
    )
    expect(
      screen.queryByPlaceholderText('resourceSearch.placeholder')
    ).not.toBeInTheDocument()
  })
})
