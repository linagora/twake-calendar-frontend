import { RootState } from '@common/app/store'
import EventPreviewModal from '@common/components/EventPreview'
import * as eventTokenApi from '@common/features/Events/eventTokenApi'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../../utils/Renderwithproviders'

const baseEvent = {
  uid: 'event1',
  URL: '/calendars/home1/cal1/event1.ics',
  title: 'Team Sync',
  calId: 'home1/cal1',
  start: '2026-12-10T10:00:00Z',
  end: '2026-12-10T11:00:00Z',
  timezone: 'UTC',
  class: 'PUBLIC',
  organizer: { cn: 'Alice', cal_address: 'alice@example.com' },
  attendee: [
    {
      cn: 'Alice',
      cal_address: 'alice@example.com',
      partstat: 'ACCEPTED',
      rsvp: 'TRUE',
      role: 'REQ-PARTICIPANT',
      cutype: 'INDIVIDUAL'
    }
  ]
}

function makeState({
  delegated = false,
  writeAccess = false,
  ownerEmail = 'alice@example.com',
  userEmail = 'alice@example.com',
  eventOverride = {}
}: {
  delegated?: boolean
  writeAccess?: boolean
  ownerEmail?: string
  userEmail?: string
  eventOverride?: Record<string, unknown>
} = {}): RootState {
  return {
    user: {
      userData: {
        sub: 'user1',
        email: userEmail,
        openpaasId: 'home1'
      },
      organiserData: {
        cn: 'User',
        cal_address: `mailto:${userEmail}`
      }
    },
    calendars: {
      list: {
        'home1/cal1': {
          id: 'home1/cal1',
          link: '/calendars/home1/cal1.json',
          name: 'Calendar',
          color: { light: '#FF0000' },
          delegated,
          access: delegated
            ? {
                freebusy: true,
                read: true,
                write: writeAccess,
                'write-properties': false,
                all: writeAccess
              }
            : undefined,
          owner: { emails: [ownerEmail] },
          events: {
            event1: {
              ...baseEvent,
              ...eventOverride
            }
          }
        }
      },
      templist: {},
      pending: false
    }
  } as unknown as RootState
}

describe('EventPreviewModal registration link', () => {
  const originalPublicBase = window.PUBLIC_PAGE_BASE

  beforeEach(() => {
    window.PUBLIC_PAGE_BASE = 'https://excal.example.com'
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true
    })
  })

  afterEach(() => {
    window.PUBLIC_PAGE_BASE = originalPublicBase
    vi.restoreAllMocks()
  })

  it('shows the copy registration link button for owners and copies the shared event URL with a toast', async () => {
    const tokenSpy = vi
      .spyOn(eventTokenApi, 'getOrCreateEventAddAttendeeToken')
      .mockResolvedValue('tok-abc')

    renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState()
    )

    const copyBtn = screen.getByRole('button', {
      name: 'tooltip.copyRegistrationLink'
    })
    fireEvent.click(copyBtn)

    await waitFor(() => {
      expect(tokenSpy).toHaveBeenCalledWith('/calendars/home1/cal1/event1.ics')
      expect(window.navigator.clipboard.writeText).toHaveBeenCalledWith(
        'https://excal.example.com/sharedEvents?eventToken=tok-abc'
      )
    })

    expect(await screen.findByText('common.link_copied')).toBeInTheDocument()
  })

  it('shows the copy registration link button for write-delegated owners on non-private events', () => {
    renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState({
        delegated: true,
        writeAccess: true,
        ownerEmail: 'alice@example.com',
        userEmail: 'delegate@example.com'
      })
    )

    expect(
      screen.getByRole('button', { name: 'tooltip.copyRegistrationLink' })
    ).toBeInTheDocument()
  })

  it('hides the button for read-only delegates and non-organizer attendees', () => {
    const { rerender } = renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState({
        delegated: true,
        writeAccess: false,
        ownerEmail: 'alice@example.com',
        userEmail: 'viewer@example.com'
      })
    )

    expect(
      screen.queryByRole('button', { name: 'tooltip.copyRegistrationLink' })
    ).not.toBeInTheDocument()

    rerender(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />
    )
  })

  it('hides the button when the user is not the organizer', () => {
    renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState({
        ownerEmail: 'bob@example.com',
        userEmail: 'bob@example.com',
        eventOverride: {
          organizer: { cn: 'Alice', cal_address: 'alice@example.com' }
        }
      })
    )

    expect(
      screen.queryByRole('button', { name: 'tooltip.copyRegistrationLink' })
    ).not.toBeInTheDocument()
  })

  it('hides the button for delegated owners on private events', () => {
    renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState({
        delegated: true,
        writeAccess: true,
        ownerEmail: 'alice@example.com',
        userEmail: 'delegate@example.com',
        eventOverride: { class: 'PRIVATE' }
      })
    )

    expect(
      screen.queryByRole('button', { name: 'tooltip.copyRegistrationLink' })
    ).not.toBeInTheDocument()
  })

  it('shows an error toast if generating the token fails', async () => {
    vi.spyOn(
      eventTokenApi,
      'getOrCreateEventAddAttendeeToken'
    ).mockRejectedValue(new Error('Network error'))

    renderWithProviders(
      <EventPreviewModal
        eventId="event1"
        calId="home1/cal1"
        open={true}
        onClose={vi.fn()}
      />,
      makeState()
    )

    fireEvent.click(
      screen.getByRole('button', { name: 'tooltip.copyRegistrationLink' })
    )

    expect(
      await screen.findByText('eventPreview.copyLinkFailed')
    ).toBeInTheDocument()
  })
})
