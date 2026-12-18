import type { MockedFunction } from 'vitest'
import React from 'react'
import { fireEvent, screen, act, waitFor } from '@testing-library/react'
import { renderWithProviders } from '../utils/Renderwithproviders'
import { AttendeePopover } from '@common/components/Attendees/AttendeePopover'
import { userAttendee } from '@common/features/User/models/attendee'
import { searchPeople } from '@common/features/User/UserDao'
import { ChatIntentContext } from '@common/features/ChatIntent/ChatIntentProvider'
import { MailComposerContext } from '@common/features/MailComposer/useMailComposer'

vi.mock('@common/features/User/UserDao')
const mockedSearchPeople = searchPeople as MockedFunction<typeof searchPeople>

vi.mock('@common/useScreenSizeDetection', () => ({
  useScreenSizeDetection: vi.fn(() => ({
    isTooSmall: false,
    isTablet: false
  }))
}))

describe('AttendeePopover (Private)', () => {
  beforeEach(() => {
    window.MAIL_SPA_URL = 'https://mail.example.com'
  })

  it('uses private AttendeeActions implementation with chat and create event actions', () => {
    const attendee = new userAttendee({
      cal_address: 'john@example.com',
      cn: 'John Doe'
    })

    renderWithProviders(
      <AttendeePopover attendee={attendee}>
        <span>Open Popover</span>
      </AttendeePopover>,
      {
        user: {
          userData: {
            email: 'user@example.com',
            workplaceFqdn: 'example.com'
          }
        }
      }
    )

    const trigger = screen.getByText('Open Popover')
    fireEvent.click(trigger)

    // Should render mail action button
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    // Should render create event action button present in private AttendeeActions
    expect(
      screen.getByRole('button', {
        name: 'tooltip.createEventWithAttendee(attendee=John Doe)'
      })
    ).toBeInTheDocument()
  })

  it('writes to the attendee with the composer of the app', () => {
    const composeMail = vi.fn()
    const attendee = new userAttendee({
      cal_address: 'john@example.com',
      cn: 'John Doe'
    })

    renderWithProviders(
      <MailComposerContext.Provider
        value={{ canComposeMail: true, composeMail }}
      >
        <AttendeePopover attendee={attendee}>
          <span>Open Popover</span>
        </AttendeePopover>
      </MailComposerContext.Provider>,
      { user: { userData: { email: 'user@example.com' } } }
    )

    fireEvent.click(screen.getByText('Open Popover'))
    fireEvent.click(screen.getByText('ContactPopover.emailButton'))

    expect(composeMail).toHaveBeenCalledWith({ to: ['john@example.com'] })
  })

  it('opens the attendee by email when the chat intent is available', async () => {
    const openChat = vi.fn()
    mockedSearchPeople.mockResolvedValue([{ email: 'john@example.com' }])
    const attendee = new userAttendee({
      cal_address: 'john@example.com',
      cn: 'John Doe'
    })
    renderWithProviders(
      <ChatIntentContext.Provider value={openChat}>
        <AttendeePopover attendee={attendee}>
          <span>Open Popover</span>
        </AttendeePopover>
      </ChatIntentContext.Provider>,
      { user: { userData: { email: 'user@example.com' } } }
    )

    fireEvent.click(screen.getByText('Open Popover'))
    const chat = await screen.findByRole('button', {
      name: 'tooltip.openChat(attendee=John Doe)'
    })
    await waitFor(() => expect(chat).toBeEnabled())
    fireEvent.click(chat)
    expect(openChat).toHaveBeenCalledWith('john@example.com', null, 'john')
  })

  it('uses the configured URL only as the intent fallback', async () => {
    const openChat = vi.fn()
    window.CHAT_SPA_URL = 'https://chat.example.com'
    mockedSearchPeople.mockResolvedValue([{ email: 'john@example.com' }])
    try {
      const attendee = new userAttendee({
        cal_address: 'john@example.com',
        cn: 'John Doe'
      })

      renderWithProviders(
        <ChatIntentContext.Provider value={openChat}>
          <AttendeePopover attendee={attendee}>
            <span>Open Popover</span>
          </AttendeePopover>
        </ChatIntentContext.Provider>,
        {
          user: {
            userData: {
              email: 'user@example.com',
              workplaceFqdn: 'example.com'
            }
          }
        }
      )
      fireEvent.click(screen.getByText('Open Popover'))

      expect(
        screen.getByRole('button', { name: 'ContactPopover.closeButton' })
      ).toBeInTheDocument()
      const chat = await screen.findByRole('button', {
        name: 'tooltip.openChat(attendee=John Doe)'
      })
      await waitFor(() => expect(chat).toBeEnabled())
      expect(chat).not.toHaveAttribute('href')
      fireEvent.click(chat)
      expect(openChat).toHaveBeenCalledWith(
        'john@example.com',
        'https://chat.example.com',
        'john'
      )
    } finally {
      window.CHAT_SPA_URL = undefined
    }
  })

  it('links to Twake Chat off the platform', async () => {
    window.CHAT_SPA_URL = 'https://chat.example.com'
    mockedSearchPeople.mockResolvedValue([{ email: 'john@example.com' }])
    try {
      const attendee = new userAttendee({
        cal_address: 'john@example.com',
        cn: 'John Doe'
      })

      renderWithProviders(
        <AttendeePopover attendee={attendee}>
          <span>Open Popover</span>
        </AttendeePopover>,
        {
          user: {
            userData: {
              email: 'user@example.com',
              workplaceFqdn: 'example.com'
            }
          }
        }
      )
      fireEvent.click(screen.getByText('Open Popover'))

      const chat = await screen.findByRole('link', {
        name: 'tooltip.openChat(attendee=John Doe)'
      })
      expect(chat.getAttribute('href')).toMatch(/^https:\/\/chat\.example\.com/)
    } finally {
      window.CHAT_SPA_URL = undefined
    }
  })

  it('opens popover after pending hover delay on mouse enter and closes on mouse leave', () => {
    vi.useFakeTimers()
    const attendee = new userAttendee({
      cal_address: 'john@example.com',
      cn: 'John Doe'
    })

    renderWithProviders(
      <AttendeePopover attendee={attendee}>
        <span>Open Popover</span>
      </AttendeePopover>,
      {
        user: {
          userData: {
            email: 'user@example.com',
            workplaceFqdn: 'example.com'
          }
        }
      }
    )

    const trigger = screen.getByText('Open Popover')
    expect(
      screen.queryByText('ContactPopover.emailButton')
    ).not.toBeInTheDocument()

    // Mouse enter on trigger
    fireEvent.mouseEnter(trigger)
    // Not open yet before pending time delay
    expect(
      screen.queryByText('ContactPopover.emailButton')
    ).not.toBeInTheDocument()

    // Fast-forward open timer
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    // Leaving the trigger keeps the open card, leaving the card closes it
    fireEvent.mouseLeave(trigger)
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    fireEvent.mouseLeave(
      screen.getByText('ContactPopover.emailButton').closest('.MuiPaper-root')!
    )
    // Still open before close timer runs
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    // Fast-forward close timer
    act(() => {
      vi.advanceTimersByTime(200)
    })
    // Let the popover's exit transition finish
    act(() => {
      vi.runOnlyPendingTimers()
    })
    expect(
      screen.queryByText('ContactPopover.emailButton')
    ).not.toBeInTheDocument()

    vi.useRealTimers()
  })

  it('does not open popover on hover when openOnHover is false but opens on click', () => {
    vi.useFakeTimers()
    const attendee = new userAttendee({
      cal_address: 'john@example.com',
      cn: 'John Doe'
    })

    renderWithProviders(
      <AttendeePopover attendee={attendee} openOnHover={false}>
        <span>Open Popover</span>
      </AttendeePopover>,
      {
        user: {
          userData: {
            email: 'user@example.com',
            workplaceFqdn: 'example.com'
          }
        }
      }
    )

    const trigger = screen.getByText('Open Popover')

    fireEvent.mouseEnter(trigger)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(
      screen.queryByText('ContactPopover.emailButton')
    ).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    fireEvent.mouseLeave(trigger)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByText('ContactPopover.emailButton')).toBeInTheDocument()

    vi.useRealTimers()
  })
})
